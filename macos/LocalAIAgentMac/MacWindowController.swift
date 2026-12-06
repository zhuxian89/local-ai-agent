import AppKit
import WebKit

enum ConnectionState: Equatable {
    case connecting
    case connected
    case installing
    case starting
    case notInstalled
    case disconnected
}

private enum MainToolbarItem {
    static let toolbarID = NSToolbar.Identifier("LocalAIAgentMainToolbar")
    static let modeSwitcher = NSToolbarItem.Identifier("modeSwitcher")
}

@MainActor
final class MacWindowController: NSWindowController, NSWindowDelegate, NSToolbarDelegate {
    static let relayNodes = AppleShell.relayBaseURL.appendingPathComponent("nodes")

    private enum PrimaryAction {
        case none
        case installBackend
        case startInstalled(URL)
        case retry
    }

    let descriptorDirectory: URL
    let backendManager: StandaloneBackendManager
    private let autoInstallOnMissing: Bool
    private var hasAttemptedAutoInstall = false
    private var hasConnectedLocally = false

    // Toolbar controls (main windows only)
    private(set) var modeSegmentControl: NSSegmentedControl?
    let relayBar = RelayTabBar()
    private lazy var relayAccessory: NSTitlebarAccessoryViewController = {
        let accessory = NSTitlebarAccessoryViewController()
        accessory.layoutAttribute = .trailing
        // AppKit sizes titlebar accessories by frame. Let the strip measure itself as tabs are added.
        let container = NSView()
        relayBar.translatesAutoresizingMaskIntoConstraints = false
        container.addSubview(relayBar)
        NSLayoutConstraint.activate([
            relayBar.trailingAnchor.constraint(equalTo: container.trailingAnchor),
            relayBar.centerYAnchor.constraint(equalTo: container.centerYAnchor),
        ])
        accessory.view = container
        return accessory
    }()
    let profiles: RelayProfiles
    let initialStore: WKWebsiteDataStore
    var relayTabs: [RelayTab] = []
    var recentNodes: [RelayNode] = []
    var closedNodes: [RelayNode: RelayClosedPage] = [:]
    var relayTask: Task<Void, Never>?
    weak var relayParent: MacWindowController?

    // Native onboarding / status / recovery UI
    private let messageContainer = NSView()
    private let messageStack = NSStackView()
    private let messageBadgeLabel = NSTextField(labelWithString: "")
    private let messageTitle = NSTextField(labelWithString: "")
    private let messageDetail = NSTextField(wrappingLabelWithString: "")
    private let progressRow = NSStackView()
    private let progressSpinner = NSProgressIndicator()
    private let progressCaption = NSTextField(labelWithString: "")
    private let logScrollView = NSScrollView()
    private let logTextView = NSTextView()
    private let primaryButton = NSButton(title: "", target: nil, action: nil)
    private let retryButton = NSButton(title: "重试连接", target: nil, action: nil)
    private let switchModeButton = NSButton(title: "切换至远程 Relay", target: nil, action: nil)
    private let cancelButton = NSButton(title: "取消", target: nil, action: nil)
    private let secondaryActionsRow = NSStackView()
    private let reinstallButton = NSButton(title: "重新安装后台", target: nil, action: nil)
    private let copyCommandButton = NSButton(title: "复制终端安装命令", target: nil, action: nil)
    private var primaryAction: PrimaryAction = .none
    private var copyFeedbackTask: Task<Void, Never>?

    private var descriptorWatch: HostWatch?
    private var backendTask: Task<Void, Never>?
    private var isRunningBackendProcess = false
    private var titleObservation: NSKeyValueObservation?
    private var systemAppearanceObservation: NSKeyValueObservation?
    private var localEntryNavigation: WKNavigation?
    var requestedURL: URL? { page.requestedURL }
    /// The page to bring back once the backend publishes its connection details again.
    private var reconnectTarget: URL?
    /// The page on screen when a session renewal started; sign-in replaces it, and a download does not bring it back.
    private var pageBeforeRenewal: URL?
    private(set) var page: MacModePage
    private var otherPage: MacModePage?
    var local: LocalConnection? {
        get { page.local }
        set { page.local = newValue }
    }
    var mode: ConnectionMode { page.mode }
    var connectionState: ConnectionState {
        get { page.state }
        set { page.state = newValue }
    }
    var origin: BridgeOrigin { page.origin }
    var webView: WKWebView { page.webView }
    let isPopup: Bool
    lazy var downloads = MacDownloads(owner: self)
    weak var appDelegate: MacAppDelegate?

    var isShowingMessage: Bool { !messageContainer.isHidden }
    var primaryActionTitle: String? { primaryButton.isHidden ? nil : primaryButton.title }
    var logOutputText: String { logTextView.string }
    var connectionStatusText: String { statusSummary().text }

    init(
        mode: ConnectionMode,
        directory: URL,
        dataStore: WKWebsiteDataStore? = nil,
        profiles: RelayProfiles? = nil,
        popupConfiguration: WKWebViewConfiguration? = nil,
        localDescriptor: LocalHostDescriptor? = nil,
        backendManager: StandaloneBackendManager? = nil,
        autoInstallOnMissing: Bool = false
    ) {
        self.descriptorDirectory = directory
        self.backendManager = backendManager ?? StandaloneBackendManager(descriptorDirectory: directory)
        self.autoInstallOnMissing = autoInstallOnMissing
        self.profiles = profiles ?? (dataStore == nil ? .shared : RelayProfiles(persistent: false))
        initialStore = dataStore ?? .default()
        isPopup = popupConfiguration != nil
        page = MacModePage(mode: mode, dataStore: initialStore, popup: popupConfiguration)
        if let localDescriptor {
            page.local = LocalConnection(descriptor: localDescriptor)
            page.local?.pageFinished()
            page.state = .connected
            hasConnectedLocally = true
        }
        let window = NSWindow(
            contentRect: NSRect(x: 0, y: 0, width: 1120, height: 760),
            styleMask: [.titled, .closable, .miniaturizable, .resizable],
            backing: .buffered,
            defer: false
        )
        super.init(window: window)
        window.delegate = self
        window.isReleasedWhenClosed = false
        window.minSize = NSSize(width: 520, height: 420)
        window.titlebarAppearsTransparent = isPopup
        if !isPopup {
            installToolbar(on: window)
        }
        window.center()
        let content = NSView()
        window.contentView = content
        configureMessage(in: content)
        attachPage()
        updateModeAndStatusUI()
        if isPopup { watchDescriptor() }
        // The window's appearance follows the page theme, so the page reads the system setting from the application.
        systemAppearanceObservation = NSApplication.shared.observe(\.effectiveAppearance, options: [.initial, .new]) { [weak self] app, _ in
            MainActor.assumeIsolated { self?.webView.appearance = app.effectiveAppearance }
        }
    }

    required init?(coder: NSCoder) { fatalError("init(coder:) is unavailable") }

    private func attachPage() {
        guard let content = window?.contentView else { return }
        page.owner = self
        webView.uiDelegate = self
        webView.appearance = NSApp.effectiveAppearance
        webView.frame = content.bounds
        webView.autoresizingMask = [.width, .height]
        content.addSubview(webView, positioned: .below, relativeTo: messageContainer)
        titleObservation = webView.observe(\.title, options: [.new]) { [weak self] _, _ in
            MainActor.assumeIsolated { self?.updateTitle() }
        }
        setChrome(page.theme)
    }

    func activate(_ next: MacModePage) {
        if page !== next {
            relayTask?.cancel()
            if mode != next.mode {
                cancelBackendTask()
                descriptorWatch = nil
                localEntryNavigation = nil
                if mode == .local && local?.step != .ready { webView.stopLoading() }
                otherPage = page
            }
            webView.uiDelegate = nil
            webView.removeFromSuperview()
            page = next
            attachPage()
        }
        showPage()
        window?.makeFirstResponder(webView)
        updateModeAndStatusUI()
    }

    func open(_ mode: ConnectionMode, target: URL? = nil) {
        if mode != self.mode {
            activate(otherPage ?? MacModePage(mode: mode, dataStore: initialStore))
        }
        switch mode {
        case .relay:
            showPage()
            if let target, page.node?.id != RelayNode.id(in: target) {
                openRelayTarget(target)
            } else if let target {
                load(target)
            } else if page.requestedURL == nil, let account = profiles.accounts.last {
                startPicker(account: account)
            } else if page.requestedURL == nil || page.state == .disconnected {
                load(page.requestedURL ?? Self.relayNodes)
            } else if let target = page.pendingRelayTarget, page.webView.url?.path == "/nodes" {
                openNode(target, from: page, navigate: true)
            }
        case .local:
            if let failed = page.pendingUnauthorizedURL {
                page.pendingUnauthorizedURL = nil
                if target == nil {
                    recoverLocalSession(failedURL: failed)
                    watchDescriptor()
                    return
                }
            }
            let destination = target ?? local?.step.target ?? localPage ?? reconnectTarget
            do {
                let descriptor = try readDescriptor()
                if target == nil, descriptor == local?.descriptor, local?.step == .ready, page.state == .connected {
                    showPage()
                } else {
                    startSignIn(LocalConnection(descriptor: descriptor, target: destination))
                }
            } catch {
                local = nil
                reconnectTarget = destination
                presentMissingLocalBackend(allowAutoInstall: destination == nil)
            }
            watchDescriptor()
        }
        if !webView.isHidden { window?.makeFirstResponder(webView) }
        updateModeAndStatusUI()
    }

    func load(_ url: URL) {
        page.requestedURL = url
        page.navigationStatus = nil
        page.state = .connecting
        page.expectedNavigation = webView.load(URLRequest(url: url, cachePolicy: .reloadIgnoringLocalCacheData, timeoutInterval: 12))
    }

    /// A response that turns into a download never reaches `didFinish`, so it must end a pending session restore itself.
    func navigationBecameDownload() {
        page.expectedNavigation = nil
        guard case .restoring = local?.step else { return }
        if let page = pageBeforeRenewal {
            pageBeforeRenewal = nil
            local?.step = .restoring(page)
            load(page)
            return
        }
        local?.pageFinished()
        connectionState = .connected
        showPage()
        updateModeAndStatusUI()
    }

    func navigationFinished(_ navigation: WKNavigation?) {
        guard let url = webView.url else { return }
        if let navigation, navigation === localEntryNavigation, let local {
            localEntryNavigation = nil
            load(local.descriptor.signInURL)
            return
        }
        if case .signingIn = local?.step {
            // The backend's 303 removes the token before a page can be displayed.
            guard let status = page.navigationStatus, (200..<300).contains(status),
                  URLComponents(url: url, resolvingAgainstBaseURL: false)?.queryItems?.contains(where: { $0.name == "ide_token" }) != true else {
                connectionState = .disconnected
                showLocalConnectionFailure("本机独立后台未能建立会话。请确认后台已启动后重试，或切换至远程 Relay。")
                return
            }
            if let target = local?.signInFinished(at: url) { load(target); return }
        } else {
            local?.pageFinished()
        }
        if mode == .local {
            pageBeforeRenewal = nil
            hasConnectedLocally = true
        }
        connectionState = page.finishedState
        showPage()
        updateModeAndStatusUI()
        if connectionState == .connected, mode == .relay, page.node == nil, url.path == "/nodes", NavigationPolicy.sameOrigin(url) {
            pickerDidFinish(page)
        }
    }

    func recoverLocalSession(failedURL: URL) {
        guard mode == .local, let local else { return }
        pageBeforeRenewal = local.step == .ready ? committedLocalPage : nil
        do {
            if let next = try local.recover(failedURL: failedURL, readDescriptor: readDescriptor) {
                startSignIn(next)
                return
            }
        } catch {
            connectionState = .disconnected
            showLocalConnectionFailure("本机独立后台正在重启或连接信息已失效。请稍候重试，或切换至远程 Relay。")
            return
        }
        connectionState = .disconnected
        showLocalConnectionFailure("本机独立后台拒绝了会话。请确认后台已启动后重试。")
    }

    func showNavigationFailure() {
        if mode == .local {
            showLocalConnectionFailure("无法连接本机独立后台。请启动后台后重试，也可以切换至远程 Relay。")
        } else {
            showRelayError("无法连接远程 Relay（\(AppleShell.relayBaseURL.host ?? "Relay")）。请检查网络连接后重试，或切换回本机模式。")
        }
    }

    func setChrome(_ theme: ThemeColor) {
        page.theme = theme
        let color = NSColor(srgbRed: theme.red, green: theme.green, blue: theme.blue, alpha: 1)
        window?.backgroundColor = color
        window?.appearance = NSAppearance(named: theme.lightStatusBar ? .darkAqua : .aqua)
        webView.underPageBackgroundColor = color
    }

    @objc func reloadPage() {
        guard !messageContainer.isHidden else { webView.reloadFromOrigin(); return }
        if isRunningBackendProcess { return }
        // Reconnect to the page that failed, not the default entry.
        open(mode, target: local?.step.target ?? requestedURL ?? reconnectTarget)
    }

    func performPrimaryAction() {
        primaryActionTapped()
    }

    func performCancelAction() {
        cancelBackendOperation()
    }

    func selectModeSegment(_ index: Int) {
        guard let control = modeSegmentControl, (0..<control.segmentCount).contains(index) else { return }
        control.selectedSegment = index
        modeSegmentChanged(control)
    }

    @objc private func modeSegmentChanged(_ sender: NSSegmentedControl) {
        let target: ConnectionMode = sender.selectedSegment == 1 ? .relay : .local
        guard target != mode else { return }
        appDelegate?.select(target, in: self) ?? open(target)
    }

    @objc private func useRelay() { appDelegate?.select(.relay, in: self) ?? open(.relay) }
    @objc private func useLocal() { appDelegate?.select(.local, in: self) ?? open(.local) }

    @objc private func switchModeTapped() {
        if mode == .local {
            useRelay()
        } else {
            useLocal()
        }
    }

    @objc private func primaryActionTapped() {
        switch primaryAction {
        case .none:
            break
        case .installBackend:
            startOneClickInstall(automatic: false)
        case .startInstalled(let executable):
            startInstalledBackend(executable)
        case .retry:
            reloadPage()
        }
    }

    @objc private func reinstallTapped() {
        startOneClickInstall(automatic: false)
    }

    @objc private func cancelBackendOperation() {
        backendManager.cancel()
        backendTask?.cancel()
    }

    @objc private func copyInstallCommand() {
        NSPasteboard.general.clearContents()
        NSPasteboard.general.setString(StandaloneBackendManager.terminalInstallCommand, forType: .string)
        copyCommandButton.title = "已复制安装命令"
        copyFeedbackTask?.cancel()
        copyFeedbackTask = Task { [weak self] in
            try? await Task.sleep(nanoseconds: 2_000_000_000)
            guard !Task.isCancelled else { return }
            self?.copyCommandButton.title = "复制终端安装命令"
        }
    }

    func windowWillClose(_ notification: Notification) {
        cancelBackendTask()
        copyFeedbackTask?.cancel()
        copyFeedbackTask = nil
        descriptorWatch = nil
        relayTask?.cancel()
        downloads.windowClosed()
        appDelegate?.remove(self)
    }

    // MARK: - NSToolbarDelegate

    private func installToolbar(on window: NSWindow) {
        let segment = NSSegmentedControl()
        segment.segmentCount = 2
        segment.trackingMode = .selectOne
        segment.segmentStyle = .rounded
        segment.controlSize = .small
        segment.setLabel("本机", forSegment: 0)
        segment.setLabel("远程 Relay", forSegment: 1)
        segment.setWidth(64, forSegment: 0)
        segment.setWidth(95, forSegment: 1)
        segment.target = self
        segment.action = #selector(modeSegmentChanged(_:))
        modeSegmentControl = segment
        relayBar.selectNode = { [weak self] in self?.selectNode($0) }
        relayBar.closeNode = { [weak self] in self?.closeNode($0) }
        relayBar.addNode = { [weak self] in self?.showRelayNodes() }
        relayBar.reorderNode = { [weak self] node, index in self?.reorderNode(node, to: index) }
        let toolbar = NSToolbar(identifier: MainToolbarItem.toolbarID)
        toolbar.delegate = self
        toolbar.displayMode = .iconOnly
        toolbar.allowsUserCustomization = false
        toolbar.autosavesConfiguration = false
        window.toolbar = toolbar
        window.toolbarStyle = .unifiedCompact
        window.titleVisibility = .hidden
    }

    func toolbarDefaultItemIdentifiers(_ toolbar: NSToolbar) -> [NSToolbarItem.Identifier] {
        [MainToolbarItem.modeSwitcher, .flexibleSpace]
    }

    func toolbarAllowedItemIdentifiers(_ toolbar: NSToolbar) -> [NSToolbarItem.Identifier] {
        toolbarDefaultItemIdentifiers(toolbar)
    }

    func toolbar(_ toolbar: NSToolbar, itemForItemIdentifier itemIdentifier: NSToolbarItem.Identifier, willBeInsertedIntoToolbar flag: Bool) -> NSToolbarItem? {
        let item = NSToolbarItem(itemIdentifier: itemIdentifier)
        switch itemIdentifier {
        case MainToolbarItem.modeSwitcher:
            item.label = "连接模式"
            guard let modeSegmentControl else { return nil }
            item.view = modeSegmentControl
            return item
        default:
            return nil
        }
    }

    // MARK: - Local backend detection, auto-install & startup

    private func presentMissingLocalBackend(allowAutoInstall: Bool) {
        switch backendManager.detect() {
        case .notInstalled:
            if allowAutoInstall && autoInstallOnMissing && !hasAttemptedAutoInstall && !hasConnectedLocally {
                hasAttemptedAutoInstall = true
                startOneClickInstall(automatic: true)
            } else {
                connectionState = .notInstalled
                showOnboardingNotInstalled(
                    title: "尚未安装本机独立后台",
                    detail: "本机模式需要安装独立后台服务（local-ai-agent）。点击下方按钮自动下载、校验并启动，或直接切换至远程 Relay 使用其他设备。",
                    keepLog: false
                )
            }
        case .installed(let executable):
            connectionState = .disconnected
            showInstalledStopped(
                executable: executable,
                title: "本机独立后台未运行",
                detail: "已检测到本机独立后台（\(executable.path)），但当前未在运行。点击下方按钮立即启动，或切换至远程 Relay。",
                keepLog: false
            )
        }
    }

    private func startOneClickInstall(automatic: Bool) {
        cancelBackendTask()
        hasAttemptedAutoInstall = true
        connectionState = .installing
        isRunningBackendProcess = true
        clearLog()
        showBusyCard(
            badge: "本机模式 · 自动安装",
            title: automatic ? "正在为你安装本机独立后台" : "正在安装本机独立后台",
            detail: "正在从官方仓库下载、校验并启动独立后台（local-ai-agent），完成后将自动进入界面。你也可以随时切换至远程 Relay。",
            caption: "正在准备安装…",
            cancelTitle: "取消安装"
        )
        watchDescriptor()

        backendTask = Task { [weak self] in
            guard let self else { return }
            do {
                try await self.backendManager.installAndStart { [weak self] chunk in
                    Task { @MainActor in
                        self?.appendLog(chunk)
                    }
                }
                guard !Task.isCancelled, self.mode == .local else { return }
                self.isRunningBackendProcess = false
                self.progressCaption.stringValue = "安装已完成，正在等待本机后台就绪…"
                await self.waitForDescriptorAndConnect(timeoutSeconds: 15)
            } catch is CancellationError {
                self.handleBackendTaskCancelled()
            } catch StandaloneBackendError.cancelled {
                self.handleBackendTaskCancelled()
            } catch {
                self.handleBackendTaskFailure(error, wasInstalling: true)
            }
        }
    }

    private func startInstalledBackend(_ executable: URL) {
        cancelBackendTask()
        connectionState = .starting
        isRunningBackendProcess = true
        clearLog()
        showBusyCard(
            badge: "本机模式 · 启动中",
            title: "正在启动本机独立后台",
            detail: "正在启动 \(executable.path)，就绪后将自动进入界面。",
            caption: "正在启动后台服务…",
            cancelTitle: "取消启动"
        )
        watchDescriptor()

        backendTask = Task { [weak self] in
            guard let self else { return }
            do {
                try await self.backendManager.startInstalled(executable) { [weak self] chunk in
                    Task { @MainActor in
                        self?.appendLog(chunk)
                    }
                }
                guard !Task.isCancelled, self.mode == .local else { return }
                self.isRunningBackendProcess = false
                self.progressCaption.stringValue = "后台已启动，正在建立连接…"
                await self.waitForDescriptorAndConnect(timeoutSeconds: 15)
            } catch is CancellationError {
                self.handleBackendTaskCancelled()
            } catch StandaloneBackendError.cancelled {
                self.handleBackendTaskCancelled()
            } catch {
                self.handleBackendTaskFailure(error, wasInstalling: false)
            }
        }
    }

    private func waitForDescriptorAndConnect(timeoutSeconds: TimeInterval) async {
        let deadline = Date().addingTimeInterval(timeoutSeconds)
        while Date() < deadline {
            if Task.isCancelled || mode != .local { return }
            if local != nil { return }
            if let fresh = try? readDescriptor() {
                startSignIn(LocalConnection(descriptor: fresh, target: reconnectTarget))
                return
            }
            try? await Task.sleep(nanoseconds: 250_000_000)
        }
        guard !Task.isCancelled, mode == .local, local == nil else { return }
        backendTask = nil
        connectionState = .disconnected
        switch backendManager.detect() {
        case .installed(let executable):
            showInstalledStopped(
                executable: executable,
                title: "后台尚未就绪",
                detail: "命令已执行，但在 \(Int(timeoutSeconds)) 秒内未检测到本机后台连接信息。请查看下方日志，或重试连接。",
                keepLog: true
            )
        case .notInstalled:
            showOnboardingNotInstalled(
                title: "未检测到本机独立后台就绪",
                detail: "安装流程已结束，但仍未检测到本机后台。请查看下方日志后重试，或切换至远程 Relay。",
                keepLog: true
            )
        }
    }

    private func handleBackendTaskCancelled() {
        isRunningBackendProcess = false
        backendTask = nil
        guard mode == .local else { return }
        switch backendManager.detect() {
        case .notInstalled:
            connectionState = .notInstalled
            showOnboardingNotInstalled(
                title: "已取消安装本机独立后台",
                detail: "你可以随时点击下方按钮重新安装，或切换至远程 Relay 连接其他设备。",
                keepLog: !logTextView.string.isEmpty
            )
        case .installed(let executable):
            connectionState = .disconnected
            showInstalledStopped(
                executable: executable,
                title: "已取消启动本机独立后台",
                detail: "你可以重新启动本机后台，或切换至远程 Relay。",
                keepLog: !logTextView.string.isEmpty
            )
        }
    }

    private func handleBackendTaskFailure(_ error: Error, wasInstalling: Bool) {
        isRunningBackendProcess = false
        backendTask = nil
        guard mode == .local else { return }
        appendLog("\n[错误] \(error.localizedDescription)\n")
        switch backendManager.detect() {
        case .installed(let executable) where !wasInstalling:
            connectionState = .disconnected
            showInstalledStopped(
                executable: executable,
                title: "启动本机独立后台失败",
                detail: error.localizedDescription,
                keepLog: true
            )
        default:
            connectionState = .notInstalled
            showOnboardingNotInstalled(
                title: wasInstalling ? "安装本机独立后台失败" : "启动本机独立后台失败",
                detail: "\(error.localizedDescription) 你可以重试安装、复制命令到终端执行，或先切换至远程 Relay。",
                keepLog: true,
                primaryTitle: "重试安装本机后台"
            )
        }
    }

    private func cancelBackendTask() {
        isRunningBackendProcess = false
        backendManager.cancel()
        backendTask?.cancel()
        backendTask = nil
    }

    // MARK: - Navigation & descriptor helpers

    private func readDescriptor() throws -> LocalHostDescriptor { try .read(directory: descriptorDirectory) }

    private var localPage: URL? { webView.url.flatMap { local?.descriptor.origin.contains($0) == true ? $0 : nil } }

    /// The page last committed to the web view. `webView.url` already names a navigation that is still pending.
    private var committedLocalPage: URL? {
        webView.backForwardList.currentItem.map(\.url).flatMap { local?.descriptor.origin.contains($0) == true ? $0 : nil }
    }

    private func startSignIn(_ connection: LocalConnection) {
        reconnectTarget = nil
        local = connection
        connectionState = .connecting
        webView.isHidden = true
        messageContainer.isHidden = true
        updateModeAndStatusUI()
        // Start from a local document so WebKit sends the Strict cookie on the backend's redirect.
        if let current = webView.backForwardList.currentItem?.url, !connection.descriptor.origin.contains(current) {
            localEntryNavigation = webView.loadHTMLString("", baseURL: connection.descriptor.origin.url)
            page.expectedNavigation = localEntryNavigation
        } else {
            load(connection.descriptor.signInURL)
        }
    }

    private func watchDescriptor() {
        guard mode == .local, descriptorWatch == nil else { return }
        descriptorWatch = HostWatch(directory: descriptorDirectory) { [weak self] in self?.descriptorChanged() }
    }

    private func descriptorChanged() {
        guard mode == .local, !isRunningBackendProcess, let fresh = try? readDescriptor(), fresh != local?.descriptor else { return }
        let target = local?.step.target ?? localPage ?? reconnectTarget
        startSignIn(LocalConnection(descriptor: fresh, target: target))
    }

    // MARK: - Message / onboarding presentation

    private func showLocalConnectionFailure(_ detail: String) {
        switch backendManager.detect() {
        case .installed(let executable):
            showInstalledStopped(
                executable: executable,
                title: "无法连接本机独立后台",
                detail: detail,
                keepLog: false
            )
        case .notInstalled:
            applyCard(
                badge: "本机模式 · 未连接",
                title: "无法连接本机独立后台",
                detail: detail,
                primaryTitle: "重试连接",
                primaryAction: .retry,
                showRetry: false,
                switchTitle: "切换至远程 Relay",
                showCancel: false,
                showReinstall: true,
                showCopyCommand: true,
                showBusy: false,
                showLog: false
            )
        }
    }

    private func showOnboardingNotInstalled(title: String, detail: String, keepLog: Bool, primaryTitle: String = "一键安装并启动本机后台") {
        applyCard(
            badge: "本机模式 · 未安装",
            title: title,
            detail: detail,
            primaryTitle: primaryTitle,
            primaryAction: .installBackend,
            showRetry: false,
            switchTitle: "切换至远程 Relay",
            showCancel: false,
            showReinstall: false,
            showCopyCommand: true,
            showBusy: false,
            showLog: keepLog
        )
    }

    private func showInstalledStopped(executable: URL, title: String, detail: String, keepLog: Bool) {
        applyCard(
            badge: "本机模式 · 未运行",
            title: title,
            detail: detail,
            primaryTitle: "启动本机后台",
            primaryAction: .startInstalled(executable),
            showRetry: true,
            switchTitle: "切换至远程 Relay",
            showCancel: false,
            showReinstall: true,
            showCopyCommand: false,
            showBusy: false,
            showLog: keepLog
        )
    }

    func showRelayError(_ detail: String) {
        applyCard(
            badge: "远程 Relay · 未连接",
            title: "无法连接远程 Relay",
            detail: detail,
            primaryTitle: "重新连接 Relay",
            primaryAction: .retry,
            showRetry: false,
            switchTitle: "切换至本机模式",
            showCancel: false,
            showReinstall: false,
            showCopyCommand: false,
            showBusy: false,
            showLog: false
        )
    }

    private func showBusyCard(badge: String, title: String, detail: String, caption: String, cancelTitle: String) {
        progressCaption.stringValue = caption
        cancelButton.title = cancelTitle
        applyCard(
            badge: badge,
            title: title,
            detail: detail,
            primaryTitle: nil,
            primaryAction: .none,
            showRetry: false,
            switchTitle: "切换至远程 Relay",
            showCancel: true,
            showReinstall: false,
            showCopyCommand: false,
            showBusy: true,
            showLog: true
        )
    }

    private func applyCard(
        badge: String,
        title: String,
        detail: String,
        primaryTitle: String?,
        primaryAction: PrimaryAction,
        showRetry: Bool,
        switchTitle: String,
        showCancel: Bool,
        showReinstall: Bool,
        showCopyCommand: Bool,
        showBusy: Bool,
        showLog: Bool
    ) {
        self.primaryAction = primaryAction
        messageBadgeLabel.stringValue = badge
        messageTitle.stringValue = title
        messageDetail.stringValue = detail

        if let primaryTitle {
            primaryButton.title = primaryTitle
            primaryButton.isHidden = false
            primaryButton.isEnabled = true
        } else {
            primaryButton.isHidden = true
        }
        retryButton.isHidden = !showRetry
        switchModeButton.title = switchTitle
        switchModeButton.isHidden = false
        switchModeButton.isEnabled = true
        cancelButton.isHidden = !showCancel
        cancelButton.isEnabled = showCancel

        reinstallButton.isHidden = !showReinstall
        copyCommandButton.isHidden = !showCopyCommand
        secondaryActionsRow.isHidden = !showReinstall && !showCopyCommand

        progressRow.isHidden = !showBusy
        if showBusy {
            progressSpinner.startAnimation(nil)
        } else {
            progressSpinner.stopAnimation(nil)
        }
        logScrollView.isHidden = !showLog

        webView.isHidden = true
        messageContainer.isHidden = false
        updateModeAndStatusUI()
    }

    private func showPage() {
        let wasHidden = webView.isHidden
        progressSpinner.stopAnimation(nil)
        messageContainer.isHidden = true
        webView.isHidden = false
        if wasHidden { window?.makeFirstResponder(webView) }
    }

    private func clearLog() {
        logTextView.string = ""
    }

    private func appendLog(_ text: String) {
        guard !text.isEmpty else { return }
        let attrs: [NSAttributedString.Key: Any] = [
            .font: NSFont.monospacedSystemFont(ofSize: 11.5, weight: .regular),
            .foregroundColor: NSColor.labelColor,
        ]
        logTextView.textStorage?.append(NSAttributedString(string: text, attributes: attrs))
        logTextView.scrollToEndOfDocument(nil)
        if let lastLine = text.split(whereSeparator: \.isNewline).last.map(String.init), !lastLine.isEmpty {
            progressCaption.stringValue = lastLine
        }
    }

    private func configureMessage(in content: NSView) {
        messageBadgeLabel.font = .systemFont(ofSize: 12, weight: .medium)
        messageBadgeLabel.textColor = .secondaryLabelColor
        messageBadgeLabel.alignment = .center

        messageTitle.font = .systemFont(ofSize: 22, weight: .semibold)
        messageTitle.alignment = .center

        messageDetail.alignment = .center
        messageDetail.textColor = .secondaryLabelColor
        messageDetail.preferredMaxLayoutWidth = 480

        progressSpinner.style = .spinning
        progressSpinner.controlSize = .small
        progressCaption.font = .systemFont(ofSize: 12)
        progressCaption.textColor = .secondaryLabelColor
        progressCaption.lineBreakMode = .byTruncatingMiddle
        progressCaption.maximumNumberOfLines = 1
        progressRow.orientation = .horizontal
        progressRow.alignment = .centerY
        progressRow.spacing = 8
        progressRow.addArrangedSubview(progressSpinner)
        progressRow.addArrangedSubview(progressCaption)
        progressRow.isHidden = true

        logTextView.isEditable = false
        logTextView.isSelectable = true
        logTextView.drawsBackground = true
        logTextView.backgroundColor = .textBackgroundColor
        logTextView.textContainerInset = NSSize(width: 8, height: 8)
        logTextView.isHorizontallyResizable = false
        logTextView.autoresizingMask = [.width]
        logTextView.textContainer?.widthTracksTextView = true

        logScrollView.documentView = logTextView
        logScrollView.hasVerticalScroller = true
        logScrollView.autohidesScrollers = true
        logScrollView.borderType = .bezelBorder
        logScrollView.translatesAutoresizingMaskIntoConstraints = false
        logScrollView.isHidden = true
        NSLayoutConstraint.activate([
            logScrollView.widthAnchor.constraint(equalToConstant: 520),
            logScrollView.heightAnchor.constraint(equalToConstant: 165),
        ])

        primaryButton.bezelStyle = .rounded
        primaryButton.keyEquivalent = "\r"
        primaryButton.target = self
        primaryButton.action = #selector(primaryActionTapped)

        retryButton.bezelStyle = .rounded
        retryButton.target = self
        retryButton.action = #selector(reloadPage)

        switchModeButton.bezelStyle = .rounded
        switchModeButton.target = self
        switchModeButton.action = #selector(switchModeTapped)

        cancelButton.bezelStyle = .rounded
        cancelButton.target = self
        cancelButton.action = #selector(cancelBackendOperation)

        let mainButtonsRow = NSStackView(views: [primaryButton, retryButton, cancelButton, switchModeButton])
        mainButtonsRow.orientation = .horizontal
        mainButtonsRow.spacing = 10

        reinstallButton.bezelStyle = .inline
        reinstallButton.isBordered = false
        reinstallButton.contentTintColor = .secondaryLabelColor
        reinstallButton.font = .systemFont(ofSize: 12)
        reinstallButton.target = self
        reinstallButton.action = #selector(reinstallTapped)

        copyCommandButton.bezelStyle = .inline
        copyCommandButton.isBordered = false
        copyCommandButton.contentTintColor = .secondaryLabelColor
        copyCommandButton.font = .systemFont(ofSize: 12)
        copyCommandButton.target = self
        copyCommandButton.action = #selector(copyInstallCommand)

        secondaryActionsRow.orientation = .horizontal
        secondaryActionsRow.spacing = 16
        secondaryActionsRow.addArrangedSubview(reinstallButton)
        secondaryActionsRow.addArrangedSubview(copyCommandButton)
        secondaryActionsRow.isHidden = true

        [
            messageBadgeLabel,
            messageTitle,
            messageDetail,
            progressRow,
            logScrollView,
            mainButtonsRow,
            secondaryActionsRow,
        ].forEach { messageStack.addArrangedSubview($0) }

        messageStack.orientation = .vertical
        messageStack.alignment = .centerX
        messageStack.spacing = 12
        messageStack.translatesAutoresizingMaskIntoConstraints = false

        messageContainer.translatesAutoresizingMaskIntoConstraints = false
        messageContainer.isHidden = true
        messageContainer.addSubview(messageStack)
        content.addSubview(messageContainer)

        NSLayoutConstraint.activate([
            messageContainer.topAnchor.constraint(equalTo: content.topAnchor),
            messageContainer.bottomAnchor.constraint(equalTo: content.bottomAnchor),
            messageContainer.leadingAnchor.constraint(equalTo: content.leadingAnchor),
            messageContainer.trailingAnchor.constraint(equalTo: content.trailingAnchor),

            messageStack.centerXAnchor.constraint(equalTo: messageContainer.centerXAnchor),
            messageStack.centerYAnchor.constraint(equalTo: messageContainer.centerYAnchor),
            messageStack.leadingAnchor.constraint(greaterThanOrEqualTo: messageContainer.leadingAnchor, constant: 28),
            messageStack.trailingAnchor.constraint(lessThanOrEqualTo: messageContainer.trailingAnchor, constant: -28),
        ])
    }

    // MARK: - Toolbar & title sync

    private func statusSummary() -> (text: String, color: NSColor) {
        switch (mode, connectionState) {
        case (.local, .connected):
            return ("本机 · 已连接", .systemGreen)
        case (.local, .connecting):
            return ("本机 · 连接中", .systemOrange)
        case (.local, .installing):
            return ("本机 · 安装中", .systemOrange)
        case (.local, .starting):
            return ("本机 · 启动中", .systemOrange)
        case (.local, .notInstalled):
            return ("本机 · 未安装", .systemYellow)
        case (.local, .disconnected):
            return ("本机 · 未连接", .systemRed)
        case (.relay, .connected):
            return ("远程 · 已连接", .systemGreen)
        case (.relay, .connecting):
            return ("远程 · 连接中", .systemOrange)
        case (.relay, _):
            return ("远程 · 未连接", .systemRed)
        }
    }

    func updateModeAndStatusUI() {
        updateModeSegments()
        updateTitle()
    }

    /// 连接的是谁由选中的那一项表示；连接状态是选中项前面的圆点，悬停显示完整说明，不再单独占一块。
    private func updateModeSegments() {
        guard let control = modeSegmentControl else { return }
        updateRelayBar()
        let selected = mode == .local ? 0 : 1
        control.selectedSegment = selected
        let summary = statusSummary()
        let icons = [("desktopcomputer", "本机模式"), ("globe", "远程 Relay 模式")]
        for (index, icon) in icons.enumerated() {
            if index == selected {
                control.setImage(Self.statusDot(color: summary.color, description: summary.text), forSegment: index)
                control.setToolTip("\(summary.text)（⌘⇧\(index + 1) 切换）", forSegment: index)
            } else {
                control.setImage(NSImage(systemSymbolName: icon.0, accessibilityDescription: icon.1), forSegment: index)
                control.setToolTip("切换到\(index == 0 ? "本机" : "远程 Relay")（⌘⇧\(index + 1)）", forSegment: index)
            }
            control.setImageScaling(.scaleProportionallyDown, forSegment: index)
        }
    }

    func windowDidResize(_ notification: Notification) { updateRelayBar() }

    func updateRelayBar() {
        guard !isPopup, let window else { return }
        let index = window.titlebarAccessoryViewControllers.firstIndex { $0 === relayAccessory }
        guard mode == .relay else {
            if let index { window.removeTitlebarAccessoryViewController(at: index) }
            return
        }
        let available = window.frame.width - (modeSegmentControl?.fittingSize.width ?? 160) - 125
        relayBar.display(relayTabs, selected: page, available: available)
        let fitting = relayBar.fittingSize
        let titlebarHeight = window.frame.height - window.contentLayoutRect.maxY
        relayAccessory.view.setFrameSize(NSSize(width: fitting.width, height: max(fitting.height, titlebarHeight)))
        if index == nil { window.addTitlebarAccessoryViewController(relayAccessory) }
    }

    private static func statusDot(color: NSColor, description: String) -> NSImage {
        let image = NSImage(size: NSSize(width: 14, height: 14), flipped: false) { rect in
            color.setFill()
            NSBezierPath(ovalIn: rect.insetBy(dx: 3, dy: 3)).fill()
            return true
        }
        image.isTemplate = false
        image.accessibilityDescription = description
        return image
    }

    private func updateTitle() {
        let title = webView.title ?? ""
        let label = mode == .local ? "本机" : "远程 Relay"
        window?.title = "\(title.isEmpty ? "Local AI Agent" : title) · \(label)"
    }
}

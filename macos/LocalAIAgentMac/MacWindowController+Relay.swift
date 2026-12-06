import AppKit
import WebKit

struct RelayClosedPage {
    let url: URL
    let editedPage: Task<MacModePage?, Never>

    @MainActor init(tab: RelayTab) {
        let page = tab.page
        url = [page.webView.url, page.requestedURL].compactMap { $0 }.first { RelayNode.id(in: $0) == tab.node.id }
            ?? AppleShell.relayBaseURL.appendingPathComponent("n").appendingPathComponent(tab.node.id, isDirectory: true)
        // An edited document owns its drafts and File objects. Keep it with its node until this window closes.
        editedPage = Task {
            guard page.webView.url != nil else { page.webView.stopLoading(); return nil }
            let script = """
                return sessionStorage.getItem('mac.relay.edited') === '1'
                    || [...document.querySelectorAll('textarea,[contenteditable=true]')].some(e => e.value || e.textContent)
                    || Object.keys(sessionStorage).some(k => k.startsWith('idea-remote-drafts:') && sessionStorage[k] !== '[]');
                """
            do {
                let edited = try await page.webView.callAsyncJavaScript(script, arguments: [:], in: nil, contentWorld: .defaultClient)
                if edited as? Bool == true { return page }
            } catch { NSLog("Relay document state: %@", error.localizedDescription) }
            page.webView.stopLoading()
            return nil
        }
    }

}

extension MacWindowController {
    @objc func showRelayNodes() {
        if let relayParent { relayParent.showRelayNodes(); return }
        guard let window else { return }
        let accounts = profiles.accounts.reversed()
        guard !accounts.isEmpty else {
            startPicker(account: nil)
            return
        }
        let sheet = NSAlert()
        sheet.messageText = "登录 Relay"
        let choices = NSPopUpButton(frame: NSRect(x: 0, y: 0, width: 260, height: 26))
        for account in accounts { choices.addItem(withTitle: account.email) }
        choices.addItem(withTitle: "登录其他账号…")
        sheet.accessoryView = choices
        sheet.addButton(withTitle: "继续")
        sheet.addButton(withTitle: "取消")
        sheet.beginSheetModal(for: window) { [weak self] result in
            guard result == .alertFirstButtonReturn else { return }
            let index = choices.indexOfSelectedItem
            let options = Array(accounts)
            self?.startPicker(account: options.indices.contains(index) ? options[index] : nil)
        }
    }

    func startPicker(account: RelayAccount?, target: URL? = nil) {
        let picker = MacModePage(mode: .relay, dataStore: .nonPersistent())
        picker.pendingRelayTarget = target
        activate(picker)
        let login = AppleShell.relayBaseURL.appendingPathComponent("login")
        guard let account else { load(login); return }
        relayTask = Task {
            do {
                if let cookie = try await profiles.session(for: account) {
                    await picker.webView.configuration.websiteDataStore.httpCookieStore.setCookie(cookie)
                }
                guard !Task.isCancelled, page === picker else { return }
                load(login)
            } catch { relayFailure(error, on: picker) }
        }
    }

    func routeRelayURL(_ url: URL, from source: MacModePage) {
        if let parent = relayParent {
            parent.startPicker(account: source.relayAccount, target: RelayNode.id(in: url) == nil ? nil : url)
            parent.showWindow(nil)
            close()
        } else if source.node == nil {
            openNode(url, from: source, navigate: false)
        } else {
            if url.path == "/login" { source.state = .disconnected }
            startPicker(account: source.relayAccount, target: RelayNode.id(in: url) == nil ? nil : url)
        }
    }

    func openRelayTarget(_ url: URL) {
        if let id = RelayNode.id(in: url) {
            if let tab = relayTabs.first(where: { $0.node.id == id && $0.account == page.relayAccount }) {
                selectNode(tab.node, navigateTo: url)
            } else if page.node == nil && profiles.accounts.isEmpty {
                page.pendingRelayTarget = url
                if page.webView.url?.path == "/nodes" { openNode(url, from: page, navigate: true) }
                else { load(Self.relayNodes) }
            } else {
                startPicker(account: page.relayAccount ?? profiles.accounts.last, target: url)
            }
        } else {
            startPicker(account: page.relayAccount ?? profiles.accounts.last)
        }
    }

    private func pickerAccount(_ picker: MacModePage) async throws -> (RelayAccount, HTTPCookie) {
        guard let url = picker.webView.url, NavigationPolicy.sameOrigin(url), url.path == "/nodes",
              let before = await RelayProfiles.session(in: picker.webView.configuration.websiteDataStore) else { throw RelaySelectionError.signIn }
        let script = """
            const response = await fetch('/api/auth/me', {cache:'no-store'});
            if (!response.ok) throw Error('Relay HTTP ' + response.status);
            return await response.json();
            """
        let value = try await picker.webView.callAsyncJavaScript(script, arguments: [:], in: nil, contentWorld: .defaultClient)
        guard let user = value as? [String: Any], let id = user["id"] as? String, !id.isEmpty,
              let email = user["email"] as? String, !email.isEmpty, picker.webView.url == url,
              let cookie = await RelayProfiles.session(in: picker.webView.configuration.websiteDataStore),
              cookie.value == before.value else { throw RelaySelectionError.signIn }
        return (RelayAccount(id: id, email: email), cookie)
    }

    func pickerDidFinish(_ picker: MacModePage) {
        if let target = picker.pendingRelayTarget { openNode(target, from: picker, navigate: true); return }
        relayTask?.cancel()
        relayTask = Task {
            do {
                let (account, cookie) = try await pickerAccount(picker)
                guard page === picker, !Task.isCancelled else { return }
                try await profiles.remember(account, cookie: cookie)
                picker.relayAccount = account
            } catch { relayFailure(error, on: picker) }
        }
    }

    func openNode(_ url: URL, from picker: MacModePage, navigate: Bool) {
        guard let id = RelayNode.id(in: url) else { return }
        relayTask?.cancel()
        relayTask = Task {
            do {
                let (account, cookie) = try await pickerAccount(picker)
                let script = """
                    const response = await fetch('/api/nodes', {cache:'no-store'});
                    if (!response.ok) throw Error('Relay HTTP ' + response.status);
                    const node = (await response.json()).find(n => n.id === id);
                    return node ? node.name || node.id : null;
                    """
                let name = try await picker.webView.callAsyncJavaScript(script, arguments: ["id": id], in: nil, contentWorld: .defaultClient)
                guard let name = name as? String else { throw RelaySelectionError.unknownNode }
                guard picker.webView.url?.path == "/nodes",
                      let current = await RelayProfiles.session(in: picker.webView.configuration.websiteDataStore),
                      current.value == cookie.value else { throw RelaySelectionError.signIn }
                guard !Task.isCancelled, page === picker else { return }
                try await profiles.remember(account, cookie: current)
                let key = RelayNode(accountID: account.id, id: id)
                let store = try await profiles.authenticatedStore(for: key)
                guard !Task.isCancelled, page === picker else { return }
                if let tab = relayTabs.first(where: { $0.node == key }) {
                    selectNode(tab.node, navigateTo: navigate ? url : nil)
                    return
                }
                let closed = closedNodes[key]
                let edited = await closed?.editedPage.value
                guard !Task.isCancelled, page === picker else { return }
                let nodePage = edited ?? MacModePage(mode: .relay, dataStore: store)
                if edited == nil { nodePage.bind(to: key, account: account) }
                closedNodes.removeValue(forKey: key)
                relayTabs.append(RelayTab(node: key, account: account, name: name, page: nodePage))
                let destination = navigate ? url : edited == nil ? closed?.url ?? url : nil
                selectNode(key, navigateTo: destination)
            } catch { relayFailure(error, on: picker) }
        }
    }

    func selectNode(_ node: RelayNode, navigateTo target: URL? = nil) {
        guard let tab = relayTabs.first(where: { $0.node == node }) else { return }
        recentNodes.removeAll { $0 == node }
        recentNodes.append(node)
        activate(tab.page)
        if let target { load(target) }
        else if tab.page.state == .disconnected, let last = tab.page.requestedURL { load(last) }
    }

    func closeNode(_ node: RelayNode) {
        guard let index = relayTabs.firstIndex(where: { $0.node == node }) else { return }
        let tab = relayTabs.remove(at: index)
        closedNodes[node] = RelayClosedPage(tab: tab)
        recentNodes.removeAll { $0 == node }
        if page !== tab.page { updateRelayBar(); return }
        if let previous = recentNodes.last { selectNode(previous) }
        else { startPicker(account: tab.account) }
    }

    func reorderNode(_ node: RelayNode, to destinationIndex: Int) {
        guard let sourceIndex = relayTabs.firstIndex(where: { $0.node == node }),
              relayTabs.count > 1 else { return }
        let clamped = min(max(0, destinationIndex), relayTabs.count - 1)
        guard sourceIndex != clamped else { return }
        let tab = relayTabs.remove(at: sourceIndex)
        relayTabs.insert(tab, at: clamped)
        updateRelayBar()
    }

    private func relayFailure(_ error: Error, on picker: MacModePage) {
        guard !Task.isCancelled, page === picker else { return }
        picker.pendingRelayTarget = nil
        picker.state = .disconnected
        showRelayError(error.localizedDescription)
    }
}

private enum RelaySelectionError: LocalizedError {
    case signIn, unknownNode
    var errorDescription: String? {
        switch self {
        case .signIn: return "请重新登录 Relay 后选择节点。"
        case .unknownNode: return "此账号的节点列表中没有这台设备。点「＋」可选择其他账号。"
        }
    }
}

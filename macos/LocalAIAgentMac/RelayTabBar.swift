import AppKit
import QuartzCore

@MainActor
final class RelayTabBar: NSStackView {
    var selectNode: ((RelayNode) -> Void)?
    var closeNode: ((RelayNode) -> Void)?
    var addNode: (() -> Void)?
    var reorderNode: ((RelayNode, Int) -> Void)?

    private let add = NSButton()
    private let more = NSButton()
    private var hiddenTabs: [RelayTab] = []
    private var visibleChips: [RelayTabChip] = []
    private var signature: [String] = []
    private var draggingChip: RelayTabChip?
    private var windowObservers: [NSObjectProtocol] = []

    init() {
        super.init(frame: .zero)
        wantsLayer = true
        if #available(macOS 14.0, *) { clipsToBounds = false }
        layer?.masksToBounds = false
        orientation = .horizontal
        alignment = .centerY
        spacing = 3
        edgeInsets = NSEdgeInsets(top: 3, left: 3, bottom: 3, right: 10)
        add.image = NSImage(systemSymbolName: "plus", accessibilityDescription: "添加节点")
        add.toolTip = "添加节点"
        add.setAccessibilityLabel("添加节点")
        add.symbolConfiguration = NSImage.SymbolConfiguration(pointSize: 13, weight: .medium)
        add.widthAnchor.constraint(equalToConstant: 26).isActive = true
        add.target = self
        add.action = #selector(addClicked)
        addArrangedSubview(add)
        more.title = "更多"
        more.font = .systemFont(ofSize: 12)
        more.toolTip = "更多节点"
        for button in [add, more] {
            button.bezelStyle = .accessoryBarAction
            button.showsBorderOnlyWhileMouseInside = true
            button.heightAnchor.constraint(equalToConstant: 24).isActive = true
        }
        more.target = self
        more.action = #selector(moreClicked)
    }

    required init?(coder: NSCoder) { fatalError("init(coder:) is unavailable") }

    deinit {
        for observer in windowObservers {
            NotificationCenter.default.removeObserver(observer)
        }
    }

    override var mouseDownCanMoveWindow: Bool { false }

    override func viewDidMoveToWindow() {
        super.viewDidMoveToWindow()
        for observer in windowObservers {
            NotificationCenter.default.removeObserver(observer)
        }
        windowObservers.removeAll()
        guard let window else { return }
        let center = NotificationCenter.default
        let names: [Notification.Name] = [
            NSWindow.didBecomeKeyNotification,
            NSWindow.didResignKeyNotification,
        ]
        for name in names {
            let token = center.addObserver(forName: name, object: window, queue: .main) { [weak self] _ in
                Task { @MainActor [weak self] in
                    self?.refreshChrome()
                }
            }
            windowObservers.append(token)
        }
        refreshChrome()
    }

    override func viewDidChangeEffectiveAppearance() {
        super.viewDidChangeEffectiveAppearance()
        refreshChrome()
    }

    func display(_ tabs: [RelayTab], selected: MacModePage, available: CGFloat) {
        let labels = tabs.map { tab -> String in
            let others = tabs.filter { $0.node != tab.node && $0.name == tab.name }
            if others.contains(where: { $0.account.id == tab.account.id }) {
                return "\(tab.name) · \(tab.node.id.suffix(6))"
            }
            return others.isEmpty ? tab.name : "\(tab.name) · \(tab.account.email)"
        }
        let closeWidth: CGFloat = 16
        let leftInset: CGFloat = 8
        let rightInset: CGFloat = 4
        let innerSpacing: CGFloat = 3
        let chromeWidth = closeWidth + leftInset + rightInset + innerSpacing
        let widthsForText = labels.map {
            min(160, ceil(($0 as NSString).size(withAttributes: [.font: NSFont.systemFont(ofSize: 12, weight: .medium)]).width) + 6)
        }
        var widths = widthsForText.map { $0 + chromeWidth + spacing }
        var remaining = available - edgeInsets.left - edgeInsets.right - add.fittingSize.width - spacing
        let overflowing = widths.reduce(0, +) > remaining
        if overflowing { remaining -= more.fittingSize.width + spacing }
        var visible = Set<Int>()
        let selectedIndex = tabs.firstIndex { $0.page === selected }
        if let index = selectedIndex { widths[index] = min(widths[index], max(52, floor(remaining))) }
        if let index = selectedIndex { visible.insert(index); remaining -= widths[index] }
        for index in tabs.indices where !visible.contains(index) && widths[index] <= remaining {
            visible.insert(index)
            remaining -= widths[index]
        }
        hiddenTabs = tabs.indices.filter { !visible.contains($0) }.map { tabs[$0] }
        let next = tabs.indices.map {
            "\(ObjectIdentifier(tabs[$0].page))|\(labels[$0])|\(visible.contains($0))|\(widths[$0])|\($0 == selectedIndex)"
        }
        if next == signature, add.superview != nil { return }
        signature = next
        visibleChips.removeAll()
        for view in arrangedSubviews { removeArrangedSubview(view); view.removeFromSuperview() }
        for index in tabs.indices where visible.contains(index) {
            let tab = tabs[index]
            let isSelected = index == selectedIndex
            let button = RelayTabTitleButton(title: labels[index], node: tab.node, target: self, action: #selector(tabClicked(_:)))
            button.font = .systemFont(ofSize: 12, weight: isSelected ? .medium : .regular)
            button.setAccessibilityValue(isSelected ? 1 : 0)
            button.isBordered = false
            button.lineBreakMode = .byTruncatingMiddle
            button.toolTip = "\(tab.account.email) · \(tab.name) · \(tab.node.id)"
            button.widthAnchor.constraint(equalToConstant: max(14, widths[index] - chromeWidth - spacing)).isActive = true

            let close = RelayTabCloseButton(node: tab.node, target: self, action: #selector(closeClicked(_:)))
            let closeLabel = "关闭\(labels[index])"
            close.toolTip = closeLabel
            close.setAccessibilityLabel(closeLabel)
            close.widthAnchor.constraint(equalToConstant: closeWidth).isActive = true
            close.heightAnchor.constraint(equalToConstant: closeWidth).isActive = true

            let chip = RelayTabChip(
                node: tab.node,
                tabIndex: index,
                titleButton: button,
                closeButton: close,
                leftInset: leftInset,
                rightInset: rightInset,
                innerSpacing: innerSpacing
            )
            chip.isSelected = isSelected
            chip.onHoverChange = { [weak self] in self?.needsDisplay = true }
            chip.onMouseDown = { [weak self, weak chip] event in
                guard let self, let chip else { return }
                self.trackDrag(for: chip, startEvent: event)
            }
            button.ownerChip = chip
            chip.heightAnchor.constraint(equalToConstant: 24).isActive = true
            chip.refreshAppearance(isKeyWindow: window?.isKeyWindow ?? true)
            visibleChips.append(chip)
            addArrangedSubview(chip)
        }
        if !hiddenTabs.isEmpty { addArrangedSubview(more) }
        addArrangedSubview(add)
        needsDisplay = true
    }

    override func draw(_ dirtyRect: NSRect) {
        super.draw(dirtyRect)
        guard visibleChips.count > 1 else { return }
        let isDark = effectiveAppearance.bestMatch(from: [.darkAqua, .aqua]) == .darkAqua
        let dividerColor = isDark
            ? NSColor.white.withAlphaComponent(0.11)
            : NSColor.black.withAlphaComponent(0.12)
        dividerColor.setFill()
        for index in 0..<(visibleChips.count - 1) {
            let current = visibleChips[index]
            let next = visibleChips[index + 1]
            if current.isSelected || next.isSelected
                || current.isHovered || next.isHovered
                || current === draggingChip || next === draggingChip {
                continue
            }
            let x = floor((current.frame.maxX + next.frame.minX) * 0.5)
            let height: CGFloat = 12
            let y = floor(current.frame.midY - height * 0.5)
            NSBezierPath(roundedRect: NSRect(x: x, y: y, width: 1, height: height), xRadius: 0.5, yRadius: 0.5).fill()
        }
    }

    func refreshChrome() {
        let isKey = window?.isKeyWindow ?? true
        for chip in visibleChips {
            chip.refreshAppearance(isKeyWindow: isKey)
        }
        needsDisplay = true
    }

    static func targetSlot(forCenterX centerX: CGFloat, startSlot: Int, frames: [NSRect]) -> Int {
        var slot = 0
        for index in frames.indices where index != startSlot {
            if centerX > frames[index].midX {
                slot += 1
            }
        }
        return slot
    }

    func reorderVisibleTab(from startSlot: Int, to targetSlot: Int) {
        guard visibleChips.indices.contains(startSlot), visibleChips.indices.contains(targetSlot), startSlot != targetSlot else {
            return
        }
        let movedNode = visibleChips[startSlot].node
        let targetTabIndex = visibleChips[targetSlot].tabIndex
        reorderNode?(movedNode, targetTabIndex)
    }

    private func trackDrag(for chip: RelayTabChip, startEvent: NSEvent) {
        guard let window, let startSlot = visibleChips.firstIndex(where: { $0 === chip }) else {
            selectNode?(chip.node)
            return
        }
        let chips = visibleChips
        let frames = chips.map(\.frame)
        guard let firstFrame = frames.first, let lastFrame = frames.last else {
            selectNode?(chip.node)
            return
        }
        let origFrame = frames[startSlot]
        let gap: CGFloat = frames.count > 1 ? max(0, frames[1].minX - frames[0].maxX) : spacing
        let draggedSpan = origFrame.width + gap
        let minDx = firstFrame.minX - origFrame.minX
        let maxDx = lastFrame.maxX - origFrame.maxX
        let startX = convert(startEvent.locationInWindow, from: nil).x

        var didDrag = false
        var targetSlot = startSlot

        func targetOriginX(for slot: Int) -> CGFloat {
            var x = firstFrame.minX
            for i in 0..<slot {
                let sourceIdx = i < startSlot ? i : i + 1
                x += frames[sourceIdx].width + gap
            }
            return x
        }

        window.trackEvents(
            matching: [.leftMouseDragged, .leftMouseUp],
            timeout: NSEvent.foreverDuration,
            mode: .eventTracking
        ) { event, stop in
            guard let event else {
                stop.pointee = true
                return
            }
            let currentX = self.convert(event.locationInWindow, from: nil).x
            let rawDx = currentX - startX

            switch event.type {
            case .leftMouseDragged:
                if !didDrag && abs(rawDx) >= 4 {
                    didDrag = true
                    self.draggingChip = chip
                    chip.isDragging = true
                    chip.layer?.zPosition = 30
                    chip.refreshAppearance(isKeyWindow: window.isKeyWindow)
                    self.needsDisplay = true
                }
                guard didDrag else { return }

                let dx = min(maxDx, max(minDx, rawDx))
                CATransaction.begin()
                CATransaction.setDisableActions(true)
                chip.layer?.transform = CATransform3DMakeTranslation(dx, 0, 0)
                CATransaction.commit()

                let liveCenter = origFrame.midX + dx
                let nextTarget = Self.targetSlot(forCenterX: liveCenter, startSlot: startSlot, frames: frames)
                if nextTarget != targetSlot {
                    targetSlot = nextTarget
                    CATransaction.begin()
                    CATransaction.setAnimationDuration(0.17)
                    CATransaction.setAnimationTimingFunction(CAMediaTimingFunction(controlPoints: 0.22, 1.0, 0.36, 1.0))
                    for (index, sibling) in chips.enumerated() where index != startSlot {
                        var shift: CGFloat = 0
                        if index > startSlot && index <= targetSlot {
                            shift = -draggedSpan
                        } else if index < startSlot && index >= targetSlot {
                            shift = draggedSpan
                        }
                        sibling.layer?.transform = shift == 0
                            ? CATransform3DIdentity
                            : CATransform3DMakeTranslation(shift, 0, 0)
                    }
                    CATransaction.commit()
                }

            case .leftMouseUp:
                stop.pointee = true
                if !didDrag {
                    self.selectNode?(chip.node)
                    return
                }

                let settleDx = targetOriginX(for: targetSlot) - origFrame.minX
                let movedNode = chip.node
                let targetTabIndex = chips[targetSlot].tabIndex
                let didMove = targetSlot != startSlot

                CATransaction.begin()
                CATransaction.setAnimationDuration(0.16)
                CATransaction.setAnimationTimingFunction(CAMediaTimingFunction(controlPoints: 0.22, 1.0, 0.36, 1.0))
                CATransaction.setCompletionBlock { [weak self] in
                    Task { @MainActor [weak self] in
                        guard let self else { return }
                        CATransaction.begin()
                        CATransaction.setDisableActions(true)
                        for item in chips {
                            item.layer?.transform = CATransform3DIdentity
                            item.layer?.zPosition = 0
                        }
                        CATransaction.commit()
                        chip.isDragging = false
                        self.draggingChip = nil
                        if didMove {
                            self.reorderNode?(movedNode, targetTabIndex)
                        }
                        self.selectNode?(movedNode)
                        self.refreshChrome()
                    }
                }
                chip.layer?.transform = CATransform3DMakeTranslation(settleDx, 0, 0)
                CATransaction.commit()

            default:
                break
            }
        }
    }

    @objc private func addClicked() { addNode?() }
    @objc private func tabClicked(_ button: RelayNodeButton) { selectNode?(button.node) }
    @objc private func closeClicked(_ button: RelayNodeButton) { closeNode?(button.node) }
    @objc private func moreClicked() {
        overflowMenu().popUp(positioning: nil, at: NSPoint(x: 0, y: -3), in: more)
    }

    func overflowMenu() -> NSMenu {
        let menu = NSMenu()
        for tab in hiddenTabs {
            let item = menu.addItem(withTitle: "\(tab.name) · \(tab.account.email) · \(tab.node.id.suffix(6))", action: #selector(menuClick(_:)), keyEquivalent: "")
            item.target = self
            item.representedObject = tab.node
        }
        return menu
    }
    @objc private func menuClick(_ item: NSMenuItem) {
        if let node = item.representedObject as? RelayNode { selectNode?(node) }
    }
}

@MainActor
private final class RelayTabChip: NSStackView {
    let node: RelayNode
    let tabIndex: Int
    private let titleButton: RelayTabTitleButton
    private let closeButton: RelayTabCloseButton
    private var trackingArea: NSTrackingArea?

    var isSelected = false
    var isHovered = false
    var isDragging = false
    var onHoverChange: (() -> Void)?
    var onMouseDown: ((NSEvent) -> Void)?

    private static let cornerRadius: CGFloat = 6.5

    init(
        node: RelayNode,
        tabIndex: Int,
        titleButton: RelayTabTitleButton,
        closeButton: RelayTabCloseButton,
        leftInset: CGFloat,
        rightInset: CGFloat,
        innerSpacing: CGFloat
    ) {
        self.node = node
        self.tabIndex = tabIndex
        self.titleButton = titleButton
        self.closeButton = closeButton
        super.init(frame: .zero)
        wantsLayer = true
        layerContentsRedrawPolicy = .onSetNeedsDisplay
        if #available(macOS 14.0, *) { clipsToBounds = false }
        layer?.masksToBounds = false
        orientation = .horizontal
        alignment = .centerY
        spacing = innerSpacing
        edgeInsets = NSEdgeInsets(top: 0, left: leftInset, bottom: 0, right: rightInset)
        addArrangedSubview(titleButton)
        addArrangedSubview(closeButton)
    }

    required init?(coder: NSCoder) { fatalError("init(coder:) is unavailable") }

    override var mouseDownCanMoveWindow: Bool { false }

    override func updateTrackingAreas() {
        super.updateTrackingAreas()
        if let trackingArea { removeTrackingArea(trackingArea) }
        let area = NSTrackingArea(
            rect: .zero,
            options: [.mouseEnteredAndExited, .activeInKeyWindow, .inVisibleRect],
            owner: self,
            userInfo: nil
        )
        addTrackingArea(area)
        trackingArea = area
    }

    override func layout() {
        super.layout()
        updateShadow(isKeyWindow: window?.isKeyWindow ?? true)
    }

    override func mouseEntered(with event: NSEvent) {
        super.mouseEntered(with: event)
        isHovered = true
        refreshAppearance(isKeyWindow: window?.isKeyWindow ?? true)
        onHoverChange?()
    }

    override func mouseExited(with event: NSEvent) {
        super.mouseExited(with: event)
        isHovered = false
        refreshAppearance(isKeyWindow: window?.isKeyWindow ?? true)
        onHoverChange?()
    }

    override func mouseDown(with event: NSEvent) {
        let local = convert(event.locationInWindow, from: nil)
        if closeButton.frame.contains(local) {
            super.mouseDown(with: event)
            return
        }
        onMouseDown?(event)
    }

    func handleTitleMouseDown(_ event: NSEvent) {
        onMouseDown?(event)
    }

    func refreshAppearance(isKeyWindow: Bool) {
        let isDark = effectiveAppearance.bestMatch(from: [.darkAqua, .aqua]) == .darkAqua
        titleButton.font = .systemFont(ofSize: 12, weight: isSelected ? .medium : .regular)
        if isSelected {
            if isKeyWindow {
                titleButton.contentTintColor = isDark
                    ? NSColor.white.withAlphaComponent(0.95)
                    : NSColor.black.withAlphaComponent(0.90)
            } else {
                titleButton.contentTintColor = isDark
                    ? NSColor.white.withAlphaComponent(0.64)
                    : NSColor.black.withAlphaComponent(0.56)
            }
        } else if isHovered || isDragging {
            titleButton.contentTintColor = isDark
                ? NSColor.white.withAlphaComponent(0.84)
                : NSColor.black.withAlphaComponent(0.82)
        } else {
            titleButton.contentTintColor = .secondaryLabelColor
        }
        closeButton.updateBaseTint(emphasized: isSelected || isHovered || isDragging, isDark: isDark)
        updateShadow(isKeyWindow: isKeyWindow)
        needsDisplay = true
    }

    private func updateShadow(isKeyWindow: Bool) {
        guard let layer else { return }
        let isDark = effectiveAppearance.bestMatch(from: [.darkAqua, .aqua]) == .darkAqua
        let radius = Self.cornerRadius
        if isDragging {
            layer.shadowColor = NSColor.black.cgColor
            layer.shadowOpacity = isDark ? 0.50 : 0.18
            layer.shadowRadius = 6.0
            layer.shadowOffset = CGSize(width: 0, height: -3.0)
            layer.shadowPath = CGPath(roundedRect: bounds, cornerWidth: radius, cornerHeight: radius, transform: nil)
        } else if isSelected && isKeyWindow {
            layer.shadowColor = NSColor.black.cgColor
            layer.shadowOpacity = isDark ? 0.42 : 0.12
            layer.shadowRadius = 2.0
            layer.shadowOffset = CGSize(width: 0, height: -1.0)
            layer.shadowPath = CGPath(roundedRect: bounds, cornerWidth: radius, cornerHeight: radius, transform: nil)
        } else {
            layer.shadowOpacity = 0
            layer.shadowPath = nil
        }
    }

    override func draw(_ dirtyRect: NSRect) {
        super.draw(dirtyRect)
        guard bounds.width > 1, bounds.height > 1 else { return }
        let isDark = effectiveAppearance.bestMatch(from: [.darkAqua, .aqua]) == .darkAqua
        let isKeyWindow = window?.isKeyWindow ?? true
        let radius = Self.cornerRadius
        let fillPath = NSBezierPath(roundedRect: bounds, xRadius: radius, yRadius: radius)

        if isSelected {
            if isKeyWindow {
                let top = isDark ? NSColor.white.withAlphaComponent(0.21) : NSColor.white
                let bottom = isDark ? NSColor.white.withAlphaComponent(0.145) : NSColor(white: 0.975, alpha: 1.0)
                NSGradient(starting: top, ending: bottom)?.draw(in: fillPath, angle: -90)

                // Subtle top specular highlight (native macOS pill rim light)
                NSGraphicsContext.saveGraphicsState()
                fillPath.addClip()
                let specular = isDark ? NSColor.white.withAlphaComponent(0.28) : NSColor.white.withAlphaComponent(0.92)
                specular.setStroke()
                let topLine = NSBezierPath()
                topLine.lineWidth = 1.0
                topLine.move(to: NSPoint(x: bounds.minX + radius * 0.6, y: bounds.maxY - 0.5))
                topLine.line(to: NSPoint(x: bounds.maxX - radius * 0.6, y: bounds.maxY - 0.5))
                topLine.stroke()
                NSGraphicsContext.restoreGraphicsState()

                let strokeColor = isDark ? NSColor.white.withAlphaComponent(0.14) : NSColor.black.withAlphaComponent(0.10)
                strokeColor.setStroke()
                let strokePath = NSBezierPath(roundedRect: bounds.insetBy(dx: 0.25, dy: 0.25), xRadius: radius - 0.25, yRadius: radius - 0.25)
                strokePath.lineWidth = 0.5
                strokePath.stroke()
            } else {
                let fill = isDark ? NSColor.white.withAlphaComponent(0.10) : NSColor.white.withAlphaComponent(0.72)
                fill.setFill()
                fillPath.fill()

                let strokeColor = isDark ? NSColor.white.withAlphaComponent(0.08) : NSColor.black.withAlphaComponent(0.07)
                strokeColor.setStroke()
                let strokePath = NSBezierPath(roundedRect: bounds.insetBy(dx: 0.25, dy: 0.25), xRadius: radius - 0.25, yRadius: radius - 0.25)
                strokePath.lineWidth = 0.5
                strokePath.stroke()
            }
        } else if isDragging {
            let top = isDark ? NSColor.white.withAlphaComponent(0.17) : NSColor.white.withAlphaComponent(0.95)
            let bottom = isDark ? NSColor.white.withAlphaComponent(0.12) : NSColor(white: 0.96, alpha: 0.95)
            NSGradient(starting: top, ending: bottom)?.draw(in: fillPath, angle: -90)

            let strokeColor = isDark ? NSColor.white.withAlphaComponent(0.18) : NSColor.black.withAlphaComponent(0.12)
            strokeColor.setStroke()
            let strokePath = NSBezierPath(roundedRect: bounds.insetBy(dx: 0.25, dy: 0.25), xRadius: radius - 0.25, yRadius: radius - 0.25)
            strokePath.lineWidth = 0.5
            strokePath.stroke()
        } else if isHovered {
            let hoverFill = isDark ? NSColor.white.withAlphaComponent(0.075) : NSColor.black.withAlphaComponent(0.055)
            hoverFill.setFill()
            fillPath.fill()
        }
    }
}

private class RelayNodeButton: NSButton {
    let node: RelayNode
    init(title: String, node: RelayNode, target: AnyObject, action: Selector) {
        self.node = node
        super.init(frame: .zero)
        self.title = title
        self.target = target
        self.action = action
    }
    required init?(coder: NSCoder) { fatalError("init(coder:) is unavailable") }
    override var mouseDownCanMoveWindow: Bool { false }
}

@MainActor
private final class RelayTabTitleButton: RelayNodeButton {
    weak var ownerChip: RelayTabChip?

    override func mouseDown(with event: NSEvent) {
        if let ownerChip {
            ownerChip.handleTitleMouseDown(event)
            return
        }
        super.mouseDown(with: event)
    }
}

@MainActor
private final class RelayTabCloseButton: RelayNodeButton {
    private var trackingArea: NSTrackingArea?
    private var isHovered = false
    private var emphasized = false
    private var isDark = true

    init(node: RelayNode, target: AnyObject, action: Selector) {
        super.init(title: "", node: node, target: target, action: action)
        image = NSImage(systemSymbolName: "xmark", accessibilityDescription: nil)
        symbolConfiguration = NSImage.SymbolConfiguration(pointSize: 8.5, weight: .semibold)
        isBordered = false
        imagePosition = .imageOnly
    }

    required init?(coder: NSCoder) { fatalError("init(coder:) is unavailable") }

    func updateBaseTint(emphasized: Bool, isDark: Bool) {
        self.emphasized = emphasized
        self.isDark = isDark
        refreshTint()
    }

    private func refreshTint() {
        if isHovered {
            contentTintColor = isDark
                ? NSColor.white.withAlphaComponent(0.95)
                : NSColor.black.withAlphaComponent(0.88)
        } else if emphasized {
            contentTintColor = isDark
                ? NSColor.white.withAlphaComponent(0.62)
                : NSColor.black.withAlphaComponent(0.52)
        } else {
            contentTintColor = isDark
                ? NSColor.white.withAlphaComponent(0.36)
                : NSColor.black.withAlphaComponent(0.34)
        }
        needsDisplay = true
    }

    override func updateTrackingAreas() {
        super.updateTrackingAreas()
        if let trackingArea { removeTrackingArea(trackingArea) }
        let area = NSTrackingArea(
            rect: .zero,
            options: [.mouseEnteredAndExited, .activeInKeyWindow, .inVisibleRect],
            owner: self,
            userInfo: nil
        )
        addTrackingArea(area)
        trackingArea = area
    }

    override func mouseEntered(with event: NSEvent) {
        super.mouseEntered(with: event)
        isHovered = true
        refreshTint()
    }

    override func mouseExited(with event: NSEvent) {
        super.mouseExited(with: event)
        isHovered = false
        refreshTint()
    }

    override func draw(_ dirtyRect: NSRect) {
        if isHovered {
            let fill = isDark ? NSColor.white.withAlphaComponent(0.14) : NSColor.black.withAlphaComponent(0.09)
            fill.setFill()
            NSBezierPath(roundedRect: bounds, xRadius: 4, yRadius: 4).fill()
        }
        super.draw(dirtyRect)
    }
}

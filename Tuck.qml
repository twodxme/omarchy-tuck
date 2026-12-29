import QtQuick
import Quickshell
import Quickshell.Hyprland
import Quickshell.Io
import Quickshell.Services.SystemTray
import Quickshell.Wayland
import qs.Commons
import qs.Commons as Commons
import qs.Ui
import "TuckModel.js" as Model
import "AppIconModel.js" as AppIconModel

// Tuck: a divider that collapses the widgets behind it.
//
// The widgets it hides are the bar's `tray` layout section. The bar draws that
// section into whichever widget exposes `sectionHost` (the same contract the
// stock tray uses), so dragging a widget onto the divider while it is open puts
// it behind the divider, and dragging it back out returns it to the bar.
// Because the stock tray hosts the same section, use one or the other.
BarWidget {
  id: root
  moduleName: "tim.tuck"

  Commons.Translations { id: strings; directory: Qt.resolvedUrl("i18n") }
  readonly property alias strings: strings
  readonly property alias chevronItem: chevron

  // ---------------------------------------------------------------- settings

  // Every setting, validated, with defaults (TuckModel.resolve).
  readonly property var cfg: Model.resolve(settings)

  function setSetting(key, value) {
    if (!bar || !bar.shell || typeof bar.shell.updateEntryInline !== "function") return
    bar.shell.updateEntryInline(moduleName, Model.withSetting(settings, moduleName, key, value))
  }

  // ------------------------------------------------------------------- state

  // One of Model.MODES: "all" also shows the always-hidden section.
  property string mode: "collapsed"
  readonly property bool expanded: mode !== "collapsed"
  // Peek: what `press` found, for `release` to judge.
  property bool peekCollapsedAtPress: false
  property double peekPressedAt: 0
  property bool pointerInside: false
  // Hover mode. Opened by the hotkey or "start open", it waits for the pointer
  // to come and go before closing; closed under the pointer, it waits for the
  // pointer to leave before opening again.
  property bool pointerVisited: false
  property bool dismissed: false
  onExpandedChanged: {
    pointerVisited = expanded && pointerInside
    dismissed = !expanded && pointerInside
    if (expanded) startClosing()
  }
  onPointerInsideChanged: {
    if (pointerInside) pointerVisited = expanded
    else { dismissed = false; pointerLeftAt = Date.now() }
  }
  property bool settingsOpen: false
  // The popup exists only from opening until its fade-out finishes.
  onSettingsOpenChanged: {
    if (settingsOpen && settingsLoader.status === Loader.Null)
      settingsLoader.setSource("TuckSettings.qml", { tuck: root })
  }
  function unloadSettings() { if (!settingsOpen) settingsLoader.source = "" }
  // The bar opens the section while a widget is dragged (to show where it can
  // go) and while a panel from a tucked widget is open (so its widget stays on
  // screen under the panel).
  readonly property bool barDragging: !!bar && bar.traySectionDragActive === true
  readonly property bool holdOpen: barDragging || (!!bar && bar.traySectionPopoutOpen === true)
  readonly property bool open: expanded || holdOpen

  // ----------------------------------------------------------------- closing

  // Click mode closes by itself: after a while, and when another app takes
  // focus. Each monitor's bar decides for itself.
  property bool appMenuOpen: false
  readonly property bool held: pointerInside || holdOpen || settingsOpen || appMenuOpen
  property double openedAt: 0
  // When something last held Tuck open; null if nothing has since it opened.
  property var lastHeldAt: null
  onHeldChanged: lastHeldAt = Date.now()
  property double pointerLeftAt: 0
  readonly property string screenName: {
    var window = root.QsWindow.window
    return window && window.screen ? window.screen.name : ""
  }
  readonly property bool closesHere: Model.closesByItself(cfg.keepOpenOnExternal, screenName)
  // The focused window's app, "" for the bar or nothing.
  readonly property string activeApp: ToplevelManager.activeToplevel
    ? String(ToplevelManager.activeToplevel.appId || "") : ""
  // The app a switch is judged against.
  property string knownApp: ""
  onActiveAppChanged: {
    if (activeApp === "") return
    switchTimer.interval = 300
    switchTimer.restart()
  }

  function startClosing() {
    openedAt = Date.now()
    lastHeldAt = held ? openedAt : null
    switchTimer.stop()
    if (activeApp !== "") knownApp = activeApp
  }

  Timer {
    interval: 1000
    repeat: true
    running: root.cfg.openOn === "click" && root.cfg.autoHide && root.expanded && root.closesHere
    onTriggered: {
      if (Model.autoHideDue({ openedAt: root.openedAt, now: Date.now(), seconds: root.cfg.autoHideSeconds,
          held: root.held, lastHeldAt: root.lastHeldAt, grace: root.cfg.autoHideGrace }))
        root.collapse()
    }
  }

  Timer {
    id: switchTimer
    onTriggered: {
      var state = { openOn: root.cfg.openOn, enabled: root.cfg.collapseOnAppSwitch,
        previousApp: root.knownApp, app: root.activeApp, held: root.held,
        grace: root.cfg.autoHideGrace, pointerAwayMs: Date.now() - root.pointerLeftAt }
      if (root.expanded && root.closesHere) {
        if (Model.appSwitchCloses(state)) {
          root.collapse()
        } else {
          // Only the pointer grace in the way: look again once it has passed.
          var away = state.pointerAwayMs
          state.grace = false
          if (Model.appSwitchCloses(state)) {
            interval = Math.max(1, 2000 - away)
            restart()
            return
          }
        }
      }
      if (root.activeApp !== "") root.knownApp = root.activeApp
    }
  }

  readonly property var tuckedIds: Model.tuckedIds(bar ? bar.layoutConfig : null)
  readonly property var stockTrayEntry: Model.stockTrayEntry(bar ? bar.layoutConfig : null)
  readonly property bool trayConflict: stockTrayEntry !== null

  // "Use Tuck instead": take over the stock tray's icon places, then remove
  // it. The settings are saved first, in one write, so a failed removal
  // leaves the tray (and the warning) with nothing lost.
  property string trayError: ""
  readonly property bool removingTray: trayRemover.running
  function useTuckInstead() {
    if (!stockTrayEntry || trayRemover.running) return
    if (!bar || !bar.shell || typeof bar.shell.updateEntryInline !== "function") return
    var imported = AppIconModel.importStockTray(stockTrayEntry)
    var icons = imported.appIcons
    // Places already chosen in Tuck win.
    for (var key in cfg.appIcons) icons[key] = cfg.appIcons[key]
    var next = Model.withSetting(settings, moduleName, "appIcons", icons)
    if (imported.alwaysHidden) next = Model.withSetting(next, moduleName, "alwaysHidden", true)
    bar.shell.updateEntryInline(moduleName, next)
    trayError = ""
    trayRemover.running = true
  }
  Process {
    id: trayRemover
    command: ["omarchy", "plugin", "disable", "omarchy.tray"]
    stderr: StdioCollector { id: trayRemoverErrors }
    onExited: function(code) {
      if (code !== 0) root.trayError = AppIconModel.plainText(trayRemoverErrors.text)
        || strings.t("settings.trayRemoveExit").arg(String(code))
    }
  }
  // Once the stock tray is gone (by the button or from a terminal), its
  // error goes too. The bar doesn't hand the section's widgets back to Tuck
  // by itself: the stock tray's slots held them, and Tuck's own were left
  // empty. Taking sectionHost away and back makes the bar build Tuck's
  // section again, and the new slots take the widgets.
  onTrayConflictChanged: {
    if (trayConflict) return
    trayError = ""
    if (!sectionHost) return
    sectionHost = null
    Qt.callLater(root.restoreSectionHost)
  }
  function restoreSectionHost() {
    if (root && !root.sectionHost) root.sectionHost = sectionArea
  }

  // ---------------------------------------------------------------- app icons

  // The apps' tray items by place, { shown, tucked, hidden }. None while
  // Omarchy's tray is on the bar, so no icon shows twice.
  readonly property var appIconList: trayConflict ? []
    : AppIconModel.visibleItems(SystemTray.items.values, bar ? bar.layoutConfig : null, Status.Passive)
  readonly property var appItems: AppIconModel.byPlace(appIconList, cfg.appIcons, cfg.alwaysHidden)
  // Moves the icons with `key` to `place` ("shown", "tucked" or "hidden").
  function setIconPlace(key, place) {
    setSetting("appIcons", AppIconModel.withPlace(cfg.appIcons, key, place))
  }
  readonly property real appIconExtent: AppIconModel.iconExtent(cfg.iconSpacing, Style.bar.iconSlot, Style.bar.iconSize)

  // The open app menu's item and the icon it hangs from. appMenuOpen (in
  // "held" above) keeps Tuck in whatever mode it was in, without opening it.
  property var appMenuItem: null
  property Item appMenuAnchor: null
  function openAppMenu(item, anchorItem, mouseEvent) {
    if (!item || !anchorItem) return
    // The icon's tooltip would sit over the menu.
    if (bar) bar.hideTooltip(anchorItem)
    if (!item.menu) {
      // No menu of its own to draw: the app shows one itself.
      var window = anchorItem.QsWindow.window
      if (!window) return
      var point = window.contentItem.mapFromItem(anchorItem, mouseEvent.x, mouseEvent.y)
      item.display(window, point.x, point.y)
      return
    }
    // Reset before switching items: the root opener follows the item's menu,
    // and a submenu's opener must not outlive the entry it shows.
    appMenu.reset()
    appMenuItem = item
    appMenuAnchor = anchorItem
    appMenuOpen = true
  }
  function closeAppMenu() { appMenuOpen = false }
  // Once the menu has faded out, it lets go of its item.
  function appMenuFaded() { if (!appMenuOpen) { appMenuItem = null; appMenuAnchor = null } }
  // The menu closes when its app quits, its icon goes, or the icon's place
  // goes out of view.
  readonly property bool appMenuFits: !!appMenuAnchor
    && AppIconModel.listed(SystemTray.items.values, appMenuItem)
    && AppIconModel.placeShows(appMenuAnchor.place, mode, holdOpen)
  onAppMenuFitsChanged: {
    if (appMenuFits) return
    // An app that quit takes its menu entries with it: drop the submenu
    // openers now rather than after the fade.
    if (!AppIconModel.listed(SystemTray.items.values, appMenuItem)) appMenu.reset()
    closeAppMenu()
  }

  // Apply "start open" once, when the bar first delivers settings, so later
  // edits never reopen it. The host sets `bar` just before them (and drops the
  // entry's id, so a bare entry arrives empty); changes before that are only
  // the widget being built. cfg may not have caught up yet.
  property bool startApplied: false
  onSettingsChanged: {
    if (startApplied || !bar) return
    startApplied = true
    if (Model.resolve(settings).startOpen) expand()
    // Bindings catch up first, so the direction read then is the real one.
    Qt.callLater(root.checkFlip)
  }

  // ------------------------------------------- tray-section host contract

  property Item sectionHost: null
  readonly property int sectionCount: tuckedIds.length
  readonly property real sectionExtent: sectionHost ? (vertical ? sectionHost.implicitHeight : sectionHost.implicitWidth) : 0
  readonly property bool towardEnd: Model.opensTowardEnd(cfg.openToward, fixedEdge)
  // The section's widgets anchor to the edge nearest the divider.
  readonly property string sectionEdge: towardEnd ? "start" : "end"
  readonly property var sectionShown: content.sectionShown

  // ---------------------------------------------------- always-hidden split

  // The section's widgets as measured in sectionHost, [{ id, length }] in bar
  // order (TuckModel.measuredSlots). Omarchy's own layout isn't a documented
  // interface, so a measurement that doesn't fit the layout counts as failed
  // and everything is treated as tucked.
  property var measuredSlots: []
  // Set once settled measurements a second apart both disagree with the
  // layout (widgets moving between sections can take a moment); until then
  // the last good one keeps showing what it showed, rather than flashing
  // everything.
  property int measureMisses: 0
  readonly property bool measureFailed: measureMisses >= 2
  property bool measureWarned: false
  // Near to far: index 0 is at the bar's start, so near when opening toward the end.
  readonly property var sectionSlots: towardEnd ? measuredSlots : measuredSlots.slice().reverse()
  readonly property var split: measureFailed
    ? { tucked: nearToFar(tuckedIds), hidden: [], tuckedLength: sectionExtent, hiddenLength: 0 }
    : Model.splitSection(sectionSlots, cfg.alwaysHiddenIds, cfg.alwaysHidden)

  function nearToFar(ids) { return towardEnd ? ids.slice() : ids.slice().reverse() }

  // `stage`: 0 right after a change, 1 once the bar has had time to place
  // the slots, 2 a second after a mismatch. Only a mismatch at stage 2
  // counts as failed.
  function measureSlots(stage) {
    // The stock tray holds the section's widgets: nothing here to measure.
    if (trayConflict) { measureMisses = 0; return }
    var host = sectionHost
    var found = []
    function walk(item) {
      var children = item ? item.children : []
      for (var i = 0; i < children.length; i++) {
        var c = children[i]
        if (("widgetKey" in c) && ("moduleName" in c)) {
          var at = c.mapToItem(host, 0, 0)
          found.push({ id: String(c.moduleName), start: vertical ? at.y : at.x })
        } else {
          walk(c)
        }
      }
    }
    if (host) walk(host)
    var slots = Model.measuredSlots(found, sectionExtent, tuckedIds)
    if (slots) {
      measuredSlots = slots
      measureMisses = 0
    } else {
      measureMisses = Math.max(measureMisses, stage)
    }
    // Logged by one bar, not once per monitor.
    if (measureFailed && !measureWarned && leads()) {
      measureWarned = true
      console.warn("tim.tuck: can't measure the tray section; treating every widget as tucked")
    }
  }
  // Measured at once (the bar moves its slots straight away), then again
  // once things settle, which also coalesces resizes.
  Timer {
    id: measureTimer
    interval: 50
    onTriggered: root.measureSlots(1)
  }
  // A failed reading may just have been early: look again now and then.
  Timer {
    interval: 1000
    repeat: true
    running: root.measureMisses > 0
    onTriggered: root.measureSlots(2)
  }
  function remeasure() {
    Qt.callLater(root.measureSlots, 0)
    measureTimer.restart()
  }
  onTuckedIdsChanged: { remeasure(); Qt.callLater(root.reconcile) }
  onSectionExtentChanged: remeasure()
  onSectionHostChanged: remeasure()
  onVerticalChanged: remeasure()
  onBarChanged: Qt.callLater(root.reconcile)

  // One instance (the first bar's) writes settings and moves widgets, so
  // monitors don't each repeat it.
  function leads() {
    var all = bars()
    return all.length === 0 || all[0] === root
  }

  // Writes the always-hidden list, keeping only ids in the section, and
  // only when it changes.
  function writeHiddenIds(ids) {
    var next = Model.keepPresent(ids, tuckedIds)
    if (Model.sameList(next, cfg.alwaysHiddenIds)) return
    setSetting("alwaysHiddenIds", next)
  }

  // The section's order (bar order) last seen, to tell what a change was.
  property var knownTray: null
  // The widget last moved, as far as Tuck knows: the one the bar is dragging
  // out of the section, or one setWidgetPlace moved. It tells apart an
  // adjacent swap, which the order alone can't. Used by the next change.
  property string moveHint: ""
  onBarDraggingChanged: if (barDragging) Qt.callLater(root.noteDragged)
  function noteDragged() {
    var found = ""
    function walk(item) {
      var children = item ? item.children : []
      for (var i = 0; i < children.length && !found; i++) {
        var c = children[i]
        if (("widgetKey" in c) && ("moduleName" in c)) {
          if (c.dragSource === true) found = String(c.moduleName)
        } else {
          walk(c)
        }
      }
    }
    walk(sectionHost)
    if (found) hintEverywhere(found)
  }
  // The instance that reconciles may sit on another monitor.
  function hintEverywhere(id) {
    bars().forEach(function(widget) { if (widget) widget.moveHint = id })
  }
  // Moves Tuck itself is making, { id: "hidden" | "tucked" }, so the next
  // changes give those widgets the status Tuck meant (reconcileHidden). Each
  // is used up when its widget moves; a failed move drops them all.
  property var moveIntents: ({})
  function intendEverywhere(intents) {
    bars().forEach(function(widget) { if (widget) widget.moveIntents = intents })
  }
  function reconcile() {
    // A plugin rescan can tear the widget down with this call still queued.
    if (!bar || typeof nearToFar !== "function") return
    var now = tuckedIds
    var before = knownTray
    knownTray = now
    if (before === null || Model.sameList(before, now)) return
    var hint = moveHint
    moveHint = ""
    var intents = moveIntents
    var moved = Model.movedId(nearToFar(before), nearToFar(now), hint)
    var left = {}
    if (moved !== null) for (var key in intents) if (key !== moved) left[key] = intents[key]
    moveIntents = left
    if (!leads()) return
    writeHiddenIds(Model.reconcileHidden(nearToFar(before), nearToFar(now), cfg.alwaysHiddenIds, hint, intents, cfg.alwaysHidden))
  }

  // When the opening direction flips, the far end changes sides: move the
  // hidden widgets over to it. knownTowardEnd is the direction the section is
  // arranged for; the first reading after settings arrive is the starting
  // point, not a flip.
  property var knownTowardEnd: null
  property bool flipPending: false
  onTowardEndChanged: Qt.callLater(root.checkFlip)
  function checkFlip() {
    if (!bar || !startApplied) return
    if (knownTowardEnd === null) knownTowardEnd = towardEnd
    if (knownTowardEnd === towardEnd) return
    if (leads()) flip()
    else knownTowardEnd = towardEnd
  }
  function flip() {
    flipPending = false
    // Flipped back before the last moves finished: nothing to do.
    if (knownTowardEnd === towardEnd) return
    if (moving) { flipPending = true; return }
    knownTowardEnd = towardEnd
    var order = nearToFar(tuckedIds)
    // What showed hidden is the run now at the near end; only it is kept.
    var run = Model.hiddenRun(order, cfg.alwaysHiddenIds, true)
    var commands = Model.flipCommands(order, cfg.alwaysHiddenIds, towardEnd)
    writeHiddenIds(run)
    if (commands.length) {
      var intents = {}
      run.forEach(function(id) { intents[id] = "hidden" })
      intendEverywhere(intents)
    }
    runCommands(commands)
  }

  // Shows widget `id` tucked ("tucked") or always hidden ("hidden"): the
  // list first, then `omarchy bar move` to the split if it needs moving.
  function setWidgetPlace(id, place) {
    var order = nearToFar(tuckedIds)
    if (order.indexOf(id) === -1 || moving) return
    var toHidden = place === "hidden"
    var commands = Model.placeCommands(id, toHidden, order, cfg.alwaysHiddenIds, towardEnd)
    writeHiddenIds(Model.placeList(id, toHidden, order, cfg.alwaysHiddenIds))
    if (commands.length) {
      var intents = {}
      intents[id] = toHidden ? "hidden" : "tucked"
      intendEverywhere(intents)
      hintEverywhere(id)
    }
    runCommands(commands)
  }

  // Untucks `ids` (the settings popup's buttons) with `omarchy bar move`.
  // The list isn't written first: the moves go one id at a time, and a
  // list pruned ahead of them would break the run in the layouts between.
  // Each step's reconcile drops the ids that left and keeps the rest.
  function untuck(ids) {
    var command = Model.untuckCommand(ids, moduleName, towardEnd)
    if (!command || moving) return
    runCommands([command])
  }

  // Runs argv lists one after another; a failure drops the rest.
  property var pendingCommands: []
  readonly property bool movingHere: mover.running || pendingCommands.length > 0
  // Moves on any bar count: they all edit the same layout.
  readonly property bool moving: {
    var all = bars()
    for (var i = 0; i < all.length; i++) if (all[i] && all[i].movingHere === true) return true
    return movingHere
  }
  onMovingChanged: if (!moving && flipPending) Qt.callLater(root.flip)
  function runCommands(commands) {
    pendingCommands = pendingCommands.concat(commands || [])
    runNext()
  }
  function runNext() {
    if (mover.running) return
    if (!pendingCommands.length) {
      if (flipPending) flip()
      return
    }
    mover.command = pendingCommands[0]
    pendingCommands = pendingCommands.slice(1)
    mover.running = true
  }
  Process {
    id: mover
    stderr: StdioCollector { id: moverErrors }
    onExited: function(code) {
      if (code !== 0) {
        console.warn("tim.tuck: moving a widget failed:", moverErrors.text)
        root.pendingCommands = []
        root.intendEverywhere({})
      }
      Qt.callLater(root.runNext)
    }
  }

  // How much of the strip shows past the arrow, along the bar: none
  // collapsed, the tucked part open, all of it in "all".
  readonly property real tuckedLength: content.tuckedLength
  readonly property real fullLength: content.stripLength
  property real revealLength: Model.revealTarget(mode, holdOpen, tuckedLength, fullLength)
  // The bar reads this to keep a panel's mark under its icon while the strip
  // slides; any value that moves with it will do.
  readonly property real revealProgress: fullLength > 0 ? Math.min(1, revealLength / fullLength) : 0

  Behavior on revealLength {
    NumberAnimation {
      duration: root.cfg.animate ? Style.duration(root.open ? 180 : 120) : 0
      easing.type: Easing.OutCubic
    }
  }

  // ------------------------------------------------------------------ actions

  function expand() { if (mode === "collapsed") mode = "open" }
  function collapse() { mode = "collapsed" }
  // To open from either side, unlike expand, which leaves "all" alone.
  function showOpen() { mode = "open" }
  function expandAll() { mode = "all" }
  function showSettings() { settingsOpen = true }
  // For IPC: only the bar on the monitor you're looking at opens it.
  function showSettingsIfFocused() {
    var window = root.QsWindow.window
    var focused = Hyprland.focusedMonitor
    if (!focused || !window || !window.screen || Hyprland.monitorFor(window.screen) === focused) showSettings()
  }
  function hideSettings() { settingsOpen = false }

  // Every monitor's instance of this widget.
  function bars() { return bar ? bar.moduleWidgets(moduleName) : [root] }
  // The method that does `action` on `widgets`, chosen once for all of them.
  function methodFor(widgets, action) {
    var modes = widgets.map(function(widget) { return widget ? widget.mode : "collapsed" })
    var method = Model.nextMethod(modes, action, cfg.alwaysHidden)
    return method === "expand" ? "showOpen" : method
  }
  function actEverywhere(action) { broadcast(methodFor(bars(), action)) }
  // A click on the arrow: "toggle" or "all".
  function act(action) {
    if (cfg.syncMonitors) actEverywhere(action)
    else root[methodFor([root], action)]()
  }

  // Hover mode: a short delay either way so passing the pointer over the bar
  // doesn't flap it open and shut.
  Timer {
    interval: 150
    running: root.cfg.openOn === "hover" && root.pointerInside && !root.expanded && !root.dismissed
    onTriggered: root.expand()
  }
  Timer {
    interval: 450
    running: root.cfg.openOn === "hover" && root.expanded && root.pointerVisited
      && !root.pointerInside && !root.holdOpen && !root.settingsOpen && !root.appMenuOpen
    onTriggered: root.collapse()
  }

  ShellIpc {
    target: "tim.tuck"
    // One handler answers for every monitor's bar; relay to all of them.
    function toggle(): void { root.actEverywhere("toggle") }
    function all(): void { root.actEverywhere("all") }
    // Peek, for a hold binding: press toggles at once, release closes again.
    function press(): void {
      root.peekCollapsedAtPress = !root.expanded
      root.peekPressedAt = Date.now()
      root.actEverywhere("toggle")
    }
    function release(): void {
      var close = Model.peekReleaseCloses(root.peekCollapsedAtPress, Date.now() - root.peekPressedAt)
      root.peekCollapsedAtPress = false
      if (close) root.broadcast("collapse")
    }
    function expand(): void { root.broadcast("expand") }
    function collapse(): void { root.broadcast("collapse") }
    function openSettings(): void { root.broadcast("showSettingsIfFocused") }
    function closeSettings(): void { root.broadcast("hideSettings") }
  }

  HoverHandler {
    onHoveredChanged: root.pointerInside = hovered
  }

  // What Tuck holds: tucked, and always hidden. The total comes from the
  // layout, so it is right from the start; which widgets are always hidden
  // needs the measured section, and until then they count as tucked.
  readonly property int hiddenWidgetCount: split.hidden.length
  readonly property int tuckedCount: Model.countShown(sectionCount - hiddenWidgetCount, appItems.tucked.length)
  readonly property int hiddenCount: hiddenWidgetCount + appItems.hidden.length
  readonly property bool hasContent: Model.hasHiddenContent(tuckedCount, hiddenCount)
  // "Hide when empty" takes the arrow away; shown app icons stay. The settings
  // popup hangs off the arrow, so the arrow stays while it's open.
  readonly property bool arrowHidden: Model.arrowHidden(cfg, hasContent, open, settingsOpen)
  readonly property var dividers: Model.dividers(cfg, mode, open, content.tuckedLength, hiddenCount)
  readonly property color lineColor: bar ? bar.barForeground : Commons.Color.foreground

  visible: !(arrowHidden && appItems.shown.length === 0)
  clip: false
  implicitWidth: vertical ? barSize : content.implicitWidth
  implicitHeight: vertical ? content.implicitHeight : barSize

  // One layout for both orientations: "along" is the bar's axis.
  Item {
    id: content
    anchors.fill: parent

    readonly property real chevronAlong: root.arrowHidden ? 0
      : (root.vertical ? chevron.implicitHeight : chevron.implicitWidth)
    // The strip, near end to far:
    // [tucked icons][tucked widgets | hidden widgets][hidden icons],
    // laid out from the bar's start, so mirrored when it opens toward the start.
    readonly property real shownIconsLength: shownIcons.length
    readonly property real tuckedIconsLength: tuckedIcons.length
    readonly property real sectionLength: root.sectionExtent
    readonly property real hiddenIconsLength: hiddenIcons.length
    readonly property real stripLength: tuckedIconsLength + sectionLength + hiddenIconsLength
    // From the near end through the split.
    readonly property real tuckedLength: tuckedIconsLength + Math.min(sectionLength, root.split.tuckedLength)
    readonly property var offsets: Model.stripOffsets(root.towardEnd, tuckedIconsLength, sectionLength, hiddenIconsLength)
    readonly property real tuckedIconsAt: offsets.tuckedIconsAt
    readonly property real sectionInStrip: offsets.sectionAt
    readonly property real hiddenIconsAt: offsets.hiddenIconsAt

    readonly property var geometry: Model.revealGeometry(root.towardEnd, chevronAlong, root.revealLength, stripLength, shownIconsLength)
    readonly property var sectionShown: {
      var g = geometry
      var span = Model.shownSpan(g.clipAt, root.revealLength, g.clipAt + g.stripAt + sectionInStrip, sectionLength)
      if (!span) return null
      return root.vertical
        ? { x: 0, y: span.start, width: root.barSize, height: span.length }
        : { x: span.start, y: 0, width: span.length, height: root.barSize }
    }

    implicitWidth: root.vertical ? root.barSize : shownIconsLength + chevronAlong + root.revealLength
    implicitHeight: root.vertical ? shownIconsLength + chevronAlong + root.revealLength : root.barSize

    // Shown app icons, beside the arrow and outside the clip: always on screen.
    AppIcons {
      id: shownIcons
      tuck: root
      place: "shown"
      items: root.appItems.shown
      extent: root.appIconExtent
      x: root.vertical ? 0 : content.geometry.shownAt
      y: root.vertical ? content.geometry.shownAt : 0
    }

    Item {
      id: sectionClip
      x: root.vertical ? 0 : content.geometry.clipAt
      y: root.vertical ? content.geometry.clipAt : 0
      width: root.vertical ? root.barSize : root.revealLength
      height: root.vertical ? root.revealLength : root.barSize
      clip: true

      Item {
        id: strip
        x: root.vertical ? 0 : content.geometry.stripAt
        y: root.vertical ? content.geometry.stripAt : 0
        width: root.vertical ? root.barSize : content.stripLength
        height: root.vertical ? content.stripLength : root.barSize

        // App icons tucked behind the arrow.
        AppIcons {
          id: tuckedIcons
          tuck: root
          place: "tucked"
          items: root.appItems.tucked
          extent: root.appIconExtent
          x: root.vertical ? 0 : content.tuckedIconsAt
          y: root.vertical ? content.tuckedIconsAt : 0
        }

        // The bar parents the tray section's widget list in here.
        Item {
          id: sectionArea
          x: root.vertical ? (root.barSize - width) / 2 : content.sectionInStrip
          y: root.vertical ? content.sectionInStrip : (root.barSize - height) / 2
          // Empty, it takes no room, except while a widget is dragged: then it
          // holds one widget's worth, so the first one has somewhere to land.
          readonly property real emptyRoom: Model.emptyDropRoom(root.sectionCount, root.barDragging, root.barSize)
          implicitWidth: Math.max(childrenRect.width, emptyRoom)
          implicitHeight: Math.max(childrenRect.height, emptyRoom)
          width: implicitWidth
          height: implicitHeight

          Component.onCompleted: root.sectionHost = sectionArea
          // A plugin rescan can tear this down after the widget is gone.
          Component.onDestruction: if (root && root.sectionHost === sectionArea) root.sectionHost = null
        }

        // Always-hidden app icons, at the far end.
        AppIcons {
          id: hiddenIcons
          tuck: root
          place: "hidden"
          items: root.appItems.hidden
          extent: root.appIconExtent
          x: root.vertical ? 0 : content.hiddenIconsAt
          y: root.vertical ? content.hiddenIconsAt : 0
        }

        // The dashed line at the split.
        DividerLine {
          readonly property real at: Model.splitLinePosition(root.towardEnd, content.stripLength, content.tuckedLength)
          visible: root.dividers.dashed
          dashed: true
          vertical: root.vertical
          color: root.lineColor
          length: Math.round(root.barSize * 0.6)
          x: root.vertical ? (root.barSize - width) / 2 : at
          y: root.vertical ? at : (root.barSize - height) / 2
        }
      }
    }

    BarIconButton {
      id: chevron
      bar: root.bar
      x: root.vertical ? 0 : content.geometry.chevronAt
      y: root.vertical ? content.geometry.chevronAt : 0
      width: implicitWidth
      height: implicitHeight
      visible: !root.arrowHidden
      // An emoji is drawn below instead: the button's glyph would tint it.
      text: root.cfg.arrowEmoji ? "" : Model.arrowText(root.cfg, root.towardEnd, root.open)
      // Without this the button hides itself while it has no text.
      hasVisualContent: true
      textRotation: root.vertical ? 90 : 0
      labelText: root.cfg.showCount && !root.open && root.tuckedCount > 0 && !root.vertical && !root.trayConflict
        ? Commons.I18n.formatNumber(root.tuckedCount, 0) : ""
      dimmed: !root.hasContent && !root.open
      // The conflict warning shows even with tooltips off: it's the one
      // thing a user has to act on.
      tooltipText: (root.trayConflict ? strings.t("tooltip.trayConflict") + (root.cfg.showTooltip ? "\n" : "") : "")
        + (root.cfg.showTooltip
          ? Model.tooltip(strings, root.tuckedCount, root.hasContent, root.open, root.cfg, Commons.I18n.formatNumber(root.cfg.autoHideSeconds, 0), root.trayConflict)
          : "")
      onPressed: function(button) {
        if (button === Qt.RightButton) root.settingsOpen = !root.settingsOpen
        else root.act(button === Qt.MiddleButton ? "all" : "toggle")
      }

      // The count label sits left of the glyph's place, shifting it over.
      TextMetrics {
        id: countMetrics
        font.family: chevron.fontFamily
        font.pixelSize: chevron.fontSize
        text: chevron.labelText
      }

      Text {
        visible: root.cfg.arrowEmoji !== ""
        anchors.centerIn: parent
        anchors.horizontalCenterOffset: chevron.labelText !== ""
          ? (countMetrics.advanceWidth + Style.space(4)) / 2 : 0
        textFormat: Text.PlainText
        text: root.cfg.arrowEmoji ? Model.arrowText(root.cfg, root.towardEnd, root.open) : ""
        font.family: chevron.fontFamily
        font.pixelSize: Style.bar.iconFont
        color: root.lineColor
        opacity: Model.arrowOpacity(root.cfg, root.open)
        scale: chevron.pressScale
      }
    }

    // The solid line, on the strip side of the arrow.
    DividerLine {
      readonly property real at: root.towardEnd ? content.geometry.clipAt - 1 : content.geometry.chevronAt
      visible: root.dividers.solid
      vertical: root.vertical
      color: root.lineColor
      length: Math.round(root.barSize * 0.6)
      x: root.vertical ? (root.barSize - width) / 2 : at
      y: root.vertical ? at : (root.barSize - height) / 2
    }
  }

  Loader { id: settingsLoader }

  AppIconMenu {
    id: appMenu
    tuck: root
    item: root.appMenuItem
    // The arrow stands in while the icon is gone and the card fades.
    anchorItem: root.appMenuAnchor || chevron
    open: root.appMenuOpen && !!root.appMenuItem
  }
}

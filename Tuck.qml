import QtQuick
import Quickshell
import Quickshell.Hyprland
import qs.Commons
import qs.Commons as Commons
import qs.Ui
import "TuckModel.js" as Model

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
  }
  onPointerInsideChanged: {
    if (pointerInside) pointerVisited = expanded
    else dismissed = false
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

  readonly property var tuckedIds: Model.tuckedIds(bar ? bar.layoutConfig : null)
  readonly property bool trayConflict: Model.hasStockTray(bar ? bar.layoutConfig : null)

  // Apply "start open" once, when the bar first delivers settings, so later
  // edits never reopen it. The host sets `bar` just before them (and drops the
  // entry's id, so a bare entry arrives empty); changes before that are only
  // the widget being built. cfg may not have caught up yet.
  property bool startApplied: false
  onSettingsChanged: {
    if (startApplied || !bar) return
    startApplied = true
    if (Model.resolve(settings).startOpen) expand()
  }

  // ------------------------------------------- tray-section host contract

  property Item sectionHost: null
  readonly property int sectionCount: tuckedIds.length
  readonly property real sectionExtent: sectionHost ? (vertical ? sectionHost.implicitHeight : sectionHost.implicitWidth) : 0
  readonly property bool towardEnd: Model.opensTowardEnd(cfg.openToward, fixedEdge)
  // The section's widgets anchor to the edge nearest the divider.
  readonly property string sectionEdge: towardEnd ? "start" : "end"
  readonly property var sectionShown: content.sectionShown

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

  // Click mode: close again after a while, but never under the pointer or
  // while something is holding the section open.
  Timer {
    interval: root.cfg.autoHideSeconds * 1000
    running: root.cfg.openOn === "click" && root.cfg.autoHide && root.expanded
      && !root.pointerInside && !root.holdOpen && !root.settingsOpen
    onTriggered: root.collapse()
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
      && !root.pointerInside && !root.holdOpen && !root.settingsOpen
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

  // The settings popup hangs off the arrow, so the arrow stays while it's open.
  visible: !(cfg.hideWhenEmpty && sectionCount === 0 && !open && !settingsOpen)
  clip: false
  implicitWidth: vertical ? barSize : content.implicitWidth
  implicitHeight: vertical ? content.implicitHeight : barSize

  // One layout for both orientations: "along" is the bar's axis.
  Item {
    id: content
    anchors.fill: parent

    function along(item) { return root.vertical ? item.implicitHeight : item.implicitWidth }

    readonly property real chevronAlong: root.vertical ? chevron.implicitHeight : chevron.implicitWidth
    // The strip, near end to far: [tucked icons][section][hidden icons],
    // laid out from the bar's start, so mirrored when it opens toward the start.
    readonly property real tuckedIconsLength: along(tuckedIcons)
    readonly property real sectionLength: root.sectionExtent
    readonly property real hiddenIconsLength: along(hiddenIcons)
    readonly property real stripLength: tuckedIconsLength + sectionLength + hiddenIconsLength
    // From the near end through the split. Until the always-hidden split
    // exists, the whole section is tucked.
    readonly property real tuckedLength: tuckedIconsLength + sectionLength
    readonly property real tuckedIconsAt: root.towardEnd ? 0 : hiddenIconsLength + sectionLength
    readonly property real sectionInStrip: root.towardEnd ? tuckedIconsLength : hiddenIconsLength
    readonly property real hiddenIconsAt: root.towardEnd ? tuckedIconsLength + sectionLength : 0

    readonly property var geometry: Model.revealGeometry(root.towardEnd, chevronAlong, root.revealLength, stripLength)
    readonly property var sectionShown: {
      var g = geometry
      var span = Model.shownSpan(g.clipAt, root.revealLength, g.clipAt + g.stripAt + sectionInStrip, sectionLength)
      if (!span) return null
      return root.vertical
        ? { x: 0, y: span.start, width: root.barSize, height: span.length }
        : { x: span.start, y: 0, width: span.length, height: root.barSize }
    }

    implicitWidth: root.vertical ? root.barSize : chevronAlong + root.revealLength
    implicitHeight: root.vertical ? chevronAlong + root.revealLength : root.barSize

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

        // App icons tucked behind the arrow (Task 7 fills it).
        Item {
          id: tuckedIcons
          x: root.vertical ? 0 : content.tuckedIconsAt
          y: root.vertical ? content.tuckedIconsAt : 0
          implicitWidth: 0
          implicitHeight: 0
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

        // Always-hidden app icons, at the far end (Task 7 fills it).
        Item {
          id: hiddenIcons
          x: root.vertical ? 0 : content.hiddenIconsAt
          y: root.vertical ? content.hiddenIconsAt : 0
          implicitWidth: 0
          implicitHeight: 0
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
      text: Model.glyph(root.cfg.iconStyle, root.towardEnd, root.open)
      textRotation: root.vertical ? 90 : 0
      labelText: root.cfg.showCount && !root.open && root.sectionCount > 0 && !root.vertical
        ? Commons.I18n.formatNumber(root.sectionCount, 0) : ""
      dimmed: root.sectionCount === 0 && !root.open
      // The conflict warning shows even with tooltips off: it's the one
      // thing a user has to act on.
      tooltipText: (root.trayConflict ? strings.t("tooltip.trayConflict") + (root.cfg.showTooltip ? "\n" : "") : "")
        + (root.cfg.showTooltip
          ? Model.tooltip(strings, root.sectionCount, root.open, root.cfg, Commons.I18n.formatNumber(root.cfg.autoHideSeconds, 0))
          : "")
      onPressed: function(button) {
        if (button === Qt.RightButton) root.settingsOpen = !root.settingsOpen
        else root.act(button === Qt.MiddleButton ? "all" : "toggle")
      }
    }
  }

  Loader { id: settingsLoader }
}

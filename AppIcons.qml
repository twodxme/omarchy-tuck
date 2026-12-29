// Adapted from Omarchy's plugins/bar/widgets/Tray.qml (MIT, © Basecamp/Omarchy contributors)
import QtQuick
import QtQuick.Effects
import Quickshell
import qs.Commons
import qs.Commons as Commons
import "AppIconModel.js" as AppIconModel

// One row (or column, on a vertical bar) of app icons for one place. It has
// no animation of its own: the strip's clip reveals it, or it sits beside
// the arrow for shown icons.
Item {
  id: row
  required property Item tuck
  required property var items
  // "shown", "tucked" or "hidden": a menu closes when its icon goes out of view.
  property string place: "tucked"
  // Length of each icon's cell along the bar.
  property real extent: Style.bar.iconSlot
  readonly property real length: (items ? items.length : 0) * extent

  readonly property bool vertical: tuck.vertical
  readonly property real across: tuck.barSize
  readonly property color foreground: tuck.bar ? tuck.bar.foreground : Commons.Color.foreground

  implicitWidth: vertical ? across : length
  implicitHeight: vertical ? length : across
  width: implicitWidth
  height: implicitHeight

  // Quickshell already resolves a tray icon into a ready image:// URL,
  // including a "?path=" fallback directory; it is used as it comes.
  function iconSource(icon) { return String(icon || "") }

  // Symbolic icons ship a fixed fill the host is meant to recolor; the
  // freedesktop "-symbolic" suffix tells them apart.
  function iconIsSymbolic(icon) {
    var name = String(icon || "").split("?")[0]
    return name.slice(-9) === "-symbolic"
  }

  Repeater {
    // Diffed by item, so a change elsewhere in the tray keeps these cells
    // (and an open menu's anchor, and a hovered tooltip) in place.
    model: ScriptModel { values: row.items || [] }

    delegate: Item {
      id: cell
      required property var modelData
      required property int index

      x: row.vertical ? 0 : index * row.extent
      y: row.vertical ? index * row.extent : 0
      width: row.vertical ? row.across : row.extent
      height: row.vertical ? row.extent : row.across

      // The bar shows a tooltip only for a target that says it's hovered.
      readonly property bool tooltipHovered: visible && opacity > 0 && mouse.containsMouse
      readonly property string place: row.place

      AppIcon {
        x: Math.round((parent.width - width) / 2)
        y: Math.round((parent.height - height) / 2)
        width: Style.bar.iconSize
        height: Style.bar.iconSize
        icon: cell.modelData ? cell.modelData.icon : ""
      }

      function act(button, mouseEvent) {
        var item = cell.modelData
        if (!item) return
        var action = AppIconModel.clickAction(button, item.onlyMenu === true)
        if (action === "menu") row.tuck.openAppMenu(item, cell, mouseEvent)
        else if (action === "activate") item.activate()
        else if (action === "secondary") item.secondaryActivate()
      }

      MouseArea {
        id: mouse
        anchors.fill: parent
        acceptedButtons: Qt.LeftButton | Qt.RightButton | Qt.MiddleButton
        hoverEnabled: true
        cursorShape: Qt.PointingHandCursor
        onEntered: {
          var item = cell.modelData
          if (row.tuck.bar && item)
            row.tuck.bar.showTooltip(cell, AppIconModel.plainText(item.tooltipTitle || item.title || item.id))
        }
        onExited: if (row.tuck.bar) row.tuck.bar.hideTooltip(cell)
        // The menu opens on press for the right button, as in Omarchy's tray.
        onPressed: function(mouseEvent) {
          if (mouseEvent.button === Qt.RightButton) cell.act("right", mouseEvent)
        }
        onClicked: function(mouseEvent) {
          if (mouseEvent.button === Qt.LeftButton) cell.act("left", mouseEvent)
          else if (mouseEvent.button === Qt.MiddleButton) cell.act("middle", mouseEvent)
        }
        onWheel: function(wheel) {
          if (cell.modelData) cell.modelData.scroll(wheel.angleDelta.y, false)
        }
      }
    }
  }

  // An app's icon, symbolic ones painted in the bar's text color so they
  // stay visible on any theme.
  component AppIcon: Item {
    id: iconRoot
    required property var icon
    readonly property bool symbolic: row.iconIsSymbolic(icon)

    Image {
      id: iconImage
      anchors.fill: parent
      fillMode: Image.PreserveAspectFit
      // Decoded at physical pixels, so PNG icons stay sharp on HiDPI displays.
      sourceSize.width: Math.round(Math.min(width, height) * Screen.devicePixelRatio)
      sourceSize.height: Math.round(Math.min(width, height) * Screen.devicePixelRatio)
      source: row.iconSource(iconRoot.icon)
      // Kept as a hidden layer so the effect can sample it.
      visible: !iconRoot.symbolic
      layer.enabled: iconRoot.symbolic
    }

    // The text color through the icon's alpha.
    Rectangle {
      anchors.fill: iconImage
      color: row.foreground
      visible: iconRoot.symbolic
      layer.enabled: iconRoot.symbolic
      layer.effect: MultiEffect {
        maskEnabled: true
        maskSource: iconImage
        maskThresholdMin: 0.5
        maskSpreadAtMin: 1.0
      }
    }
  }
}

import QtQuick
import qs.Commons
import qs.Commons as Commons
import qs.Ui
import "TuckModel.js" as Model
import "AppIconModel.js" as AppIconModel

// Tuck's settings popup. Tuck.qml loads this file only while the popup is
// open (and for its fade-out), so the bar never holds these controls, and
// the shell doesn't compile them until someone right-clicks the divider.
PopupCard {
  id: settingsPopup
  required property Item tuck
  anchorItem: tuck.chevronItem
  owner: settingsOwner
  bar: tuck.bar
  open: tuck.settingsOpen && ready
  contentWidth: settingsPopup.fittedContentWidth(Style.space(380))
  contentHeight: settingsPopup.fittedContentHeight(settingsColumn.implicitHeight)

  // Open one frame after creation so the card fades in instead of popping.
  property bool ready: false
  Component.onCompleted: Qt.callLater(function() { settingsPopup.ready = true })
  // Faded out after closing: hand the memory back. Untucking runs in Tuck,
  // so it carries on without the popup.
  // Deferred: unloading inside our own handler would destroy us mid-signal.
  function unloadIfDone() {
    if (ready && !visible && !tuck.settingsOpen) Qt.callLater(tuck.unloadSettings)
  }
  onVisibleChanged: unloadIfDone()

  // Untuck through Omarchy's own CLI, by way of Tuck so it waits for any
  // other move; the bar reloads the layout itself.
  function untuck(ids) { tuck.untuck(ids) }

  // One row per app icon key, with its place.
  readonly property var iconRows: AppIconModel.placementRows(tuck.appIconList, tuck.cfg.appIcons, tuck.cfg.alwaysHidden)
  // ButtonGroup options for `places`; always hidden only with that section
  // on. `tip`, if any, is each option's tooltip (an app icon's full id).
  function placeOptions(places, tip) {
    return places.filter(function(p) { return p !== "hidden" || tuck.cfg.alwaysHidden })
      .map(function(p) { return { value: p, label: tuck.strings.t("settings.place." + p), tooltip: tip || "" } })
  }

  // PopupCard closes on an outside click through owner.close(). The owner is
  // this object rather than the widget: a close() on the widget would make
  // the bar treat Tuck as a panel for shell summon/toggle routing.
  readonly property QtObject settingsOwner: QtObject {
    function close() { settingsPopup.tuck.settingsOpen = false }
  }

  component PlainText: Text {
    textFormat: Text.PlainText
    color: Commons.Color.popups.text
    font.family: settingsPopup.tuck.bar && settingsPopup.tuck.bar.fontFamily ? settingsPopup.tuck.bar.fontFamily : Style.font.family
    font.pixelSize: Style.font.body
    wrapMode: Text.WordWrap
  }

  component LabeledRow: Item {
    property alias label: rowLabel.text
    default property alias control: controlHolder.data
    width: parent ? parent.width : 0
    implicitHeight: Math.max(rowLabel.implicitHeight, controlHolder.childrenRect.height)
    PlainText {
      id: rowLabel
      anchors.left: parent.left
      anchors.right: controlHolder.left
      anchors.rightMargin: Style.space(8)
      anchors.verticalCenter: parent.verticalCenter
      wrapMode: Text.NoWrap
      elide: Text.ElideRight
    }
    Item {
      id: controlHolder
      anchors.right: parent.right
      anchors.verticalCenter: parent.verticalCenter
      width: childrenRect.width
      height: childrenRect.height
    }
  }

  Flickable {
    anchors.fill: parent
    contentHeight: settingsColumn.implicitHeight
    clip: true
    boundsBehavior: Flickable.StopAtBounds

    Column {
      id: settingsColumn
      width: parent.width
      spacing: Style.space(10)

      PlainText {
        text: tuck.strings.t("settings.title")
        font.pixelSize: Style.font.subtitle
        font.bold: true
      }

      PlainText {
        visible: tuck.trayConflict
        width: parent.width
        text: tuck.strings.t("settings.trayConflict")
        color: Commons.Color.urgent
      }

      PlainText {
        visible: tuck.trayConflict && tuck.trayError !== ""
        width: parent.width
        text: tuck.strings.t("settings.useTuckFailed").arg(tuck.trayError)
        color: Commons.Color.urgent
      }

      Button {
        visible: tuck.trayConflict
        text: tuck.strings.t("settings.useTuck")
        bordered: true
        enabled: !tuck.removingTray
        opacity: enabled ? 1 : 0.5
        onClicked: tuck.useTuckInstead()
      }

      // ------------------------------------------------------- behavior
      PanelSectionHeader { text: tuck.strings.t("settings.behavior") }

      LabeledRow {
        label: tuck.strings.t("settings.openOn")
        ButtonGroup {
          options: [
            { value: "click", label: tuck.strings.t("settings.openOn.click") },
            { value: "hover", label: tuck.strings.t("settings.openOn.hover") }
          ]
          value: tuck.cfg.openOn
          onChanged: function(v) { tuck.setSetting("openOn", v) }
        }
      }

      Toggle {
        width: parent.width
        label: tuck.strings.t("settings.autoHide")
        description: tuck.cfg.openOn === "hover" ? tuck.strings.t("settings.autoHide.hoverDesc") : tuck.strings.t("settings.autoHide.desc")
        checked: tuck.cfg.autoHide
        enabled: tuck.cfg.openOn === "click"
        opacity: enabled ? 1 : 0.5
        onClicked: tuck.setSetting("autoHide", !tuck.cfg.autoHide)
      }

      NumberField {
        visible: tuck.cfg.openOn === "click" && tuck.cfg.autoHide
        label: tuck.strings.t("settings.autoHideSeconds")
        from: 1
        to: 300
        value: tuck.cfg.autoHideSeconds
        onModified: function(v) { tuck.setSetting("autoHideSeconds", v) }
      }

      Toggle {
        width: parent.width
        label: tuck.strings.t("settings.collapseOnAppSwitch")
        description: tuck.strings.t("settings.collapseOnAppSwitch.desc")
        checked: tuck.cfg.collapseOnAppSwitch
        enabled: tuck.cfg.openOn === "click"
        opacity: enabled ? 1 : 0.5
        onClicked: tuck.setSetting("collapseOnAppSwitch", !tuck.cfg.collapseOnAppSwitch)
      }

      Toggle {
        width: parent.width
        label: tuck.strings.t("settings.autoHideGrace")
        description: tuck.strings.t("settings.autoHideGrace.desc")
        checked: tuck.cfg.autoHideGrace
        enabled: tuck.cfg.openOn === "click" && (tuck.cfg.autoHide || tuck.cfg.collapseOnAppSwitch)
        opacity: enabled ? 1 : 0.5
        onClicked: tuck.setSetting("autoHideGrace", !tuck.cfg.autoHideGrace)
      }

      Toggle {
        width: parent.width
        label: tuck.strings.t("settings.keepOpenOnExternal")
        description: tuck.strings.t("settings.keepOpenOnExternal.desc")
        checked: tuck.cfg.keepOpenOnExternal
        enabled: tuck.cfg.openOn === "click"
        opacity: enabled ? 1 : 0.5
        onClicked: tuck.setSetting("keepOpenOnExternal", !tuck.cfg.keepOpenOnExternal)
      }

      Toggle {
        width: parent.width
        label: tuck.strings.t("settings.startOpen")
        description: tuck.strings.t("settings.startOpen.desc")
        checked: tuck.cfg.startOpen
        onClicked: tuck.setSetting("startOpen", !tuck.cfg.startOpen)
      }

      Toggle {
        width: parent.width
        label: tuck.strings.t("settings.syncMonitors")
        description: tuck.strings.t("settings.syncMonitors.desc")
        checked: tuck.cfg.syncMonitors
        onClicked: tuck.setSetting("syncMonitors", !tuck.cfg.syncMonitors)
      }

      // ----------------------------------------------------------- look
      PanelSectionHeader { text: tuck.strings.t("settings.look") }

      Dropdown {
        width: parent.width
        label: tuck.strings.t("settings.iconStyle")
        value: tuck.cfg.iconStyle
        options: Model.ICON_STYLES.map(function(s) { return { value: s, label: tuck.strings.t("settings.iconStyle." + s) } })
        onChanged: function(v) { tuck.setSetting("iconStyle", v) }
      }

      LabeledRow {
        label: tuck.strings.t("settings.arrowEmoji")
        TextField {
          id: emojiField
          width: Style.space(64)
          horizontalAlignment: TextInput.AlignHCenter
          placeholderText: tuck.strings.t("settings.arrowEmoji.none")
          text: tuck.cfg.arrowEmoji
          // Only the last character typed is kept; emptied, the arrow is back.
          onTextEdited: {
            var emoji = Model.lastCharacter(text.trim())
            tuck.setSetting("arrowEmoji", emoji)
            text = Qt.binding(function() { return tuck.cfg.arrowEmoji })
          }
        }
      }

      Toggle {
        width: parent.width
        label: tuck.strings.t("settings.fadeEmojiWhenOpen")
        description: tuck.strings.t("settings.fadeEmojiWhenOpen.desc")
        checked: tuck.cfg.fadeEmojiWhenOpen
        enabled: tuck.cfg.arrowEmoji !== ""
        opacity: enabled ? 1 : 0.5
        onClicked: tuck.setSetting("fadeEmojiWhenOpen", !tuck.cfg.fadeEmojiWhenOpen)
      }

      LabeledRow {
        label: tuck.strings.t("settings.openToward")
        ButtonGroup {
          options: [
            { value: "auto", label: tuck.strings.t("settings.openToward.auto") },
            { value: "start", label: tuck.strings.t(tuck.vertical ? "settings.openToward.startV" : "settings.openToward.startH") },
            { value: "end", label: tuck.strings.t(tuck.vertical ? "settings.openToward.endV" : "settings.openToward.endH") }
          ]
          value: tuck.cfg.openToward
          onChanged: function(v) { tuck.setSetting("openToward", v) }
        }
      }

      Toggle {
        width: parent.width
        label: tuck.strings.t("settings.showDivider")
        description: tuck.strings.t("settings.showDivider.desc")
        checked: tuck.cfg.showDivider
        onClicked: tuck.setSetting("showDivider", !tuck.cfg.showDivider)
      }

      LabeledRow {
        label: tuck.strings.t("settings.iconSpacing")
        ButtonGroup {
          options: [
            { value: "default", label: tuck.strings.t("settings.iconSpacing.default") },
            { value: "compact", label: tuck.strings.t("settings.iconSpacing.compact") },
            { value: "tight", label: tuck.strings.t("settings.iconSpacing.tight") }
          ]
          value: tuck.cfg.iconSpacing
          onChanged: function(v) { tuck.setSetting("iconSpacing", v) }
        }
      }

      Toggle {
        width: parent.width
        label: tuck.strings.t("settings.showCount")
        description: tuck.strings.t("settings.showCount.desc")
        checked: tuck.cfg.showCount
        onClicked: tuck.setSetting("showCount", !tuck.cfg.showCount)
      }

      Toggle {
        width: parent.width
        label: tuck.strings.t("settings.hideWhenEmpty")
        description: tuck.strings.t("settings.hideWhenEmpty.desc")
        checked: tuck.cfg.hideWhenEmpty
        onClicked: tuck.setSetting("hideWhenEmpty", !tuck.cfg.hideWhenEmpty)
      }

      Toggle {
        width: parent.width
        label: tuck.strings.t("settings.showTooltip")
        description: tuck.strings.t("settings.showTooltip.desc")
        checked: tuck.cfg.showTooltip
        onClicked: tuck.setSetting("showTooltip", !tuck.cfg.showTooltip)
      }

      Toggle {
        width: parent.width
        label: tuck.strings.t("settings.animate")
        description: tuck.strings.t("settings.animate.desc")
        checked: tuck.cfg.animate
        onClicked: tuck.setSetting("animate", !tuck.cfg.animate)
      }

      // ------------------------------------------------------ placement
      PanelSectionHeader { text: tuck.strings.t("settings.placement") }

      Toggle {
        width: parent.width
        label: tuck.strings.t("settings.alwaysHidden")
        description: tuck.strings.t("settings.alwaysHidden.desc")
        checked: tuck.cfg.alwaysHidden
        onClicked: tuck.setSetting("alwaysHidden", !tuck.cfg.alwaysHidden)
      }

      PlainText {
        text: tuck.strings.t("settings.appIcons")
        font.bold: true
      }

      PlainText {
        width: parent.width
        text: tuck.strings.t(tuck.trayConflict ? "settings.appIcons.inTray"
          : settingsPopup.iconRows.length === 0 ? "settings.noAppIcons" : "settings.appIcons.note")
        opacity: 0.7
      }

      Repeater {
        model: settingsPopup.iconRows
        LabeledRow {
          required property var modelData
          label: modelData.label
          ButtonGroup {
            options: settingsPopup.placeOptions(["shown", "tucked", "hidden"], modelData.id)
            value: modelData.place
            enabled: !tuck.moving
            opacity: enabled ? 1 : 0.5
            onChanged: function(v) {
              var place = AppIconModel.placeChange(modelData.place, v)
              if (place !== null) tuck.setIconPlace(modelData.key, place)
            }
          }
        }
      }

      PlainText {
        text: tuck.strings.t("settings.tucked")
        font.bold: true
      }

      PlainText {
        visible: tuck.tuckedIds.length === 0
        width: parent.width
        text: tuck.strings.t("settings.noneTucked")
        opacity: 0.7
      }

      Repeater {
        model: tuck.tuckedIds
        LabeledRow {
          required property string modelData
          label: Model.prettyName(modelData)
          Row {
            spacing: Style.space(8)
            ButtonGroup {
              id: widgetPlaces
              visible: tuck.cfg.alwaysHidden
              options: settingsPopup.placeOptions(["tucked", "hidden"])
              value: tuck.split.hidden.indexOf(modelData) !== -1 ? "hidden" : "tucked"
              enabled: !tuck.moving
              opacity: enabled ? 1 : 0.5
              onChanged: function(v) {
                var place = AppIconModel.placeChange(widgetPlaces.value, v)
                if (place !== null) tuck.setWidgetPlace(modelData, place)
              }
            }
            Button {
              text: tuck.strings.t("settings.untuck")
              tooltipText: modelData
              enabled: !tuck.moving
              opacity: enabled ? 1 : 0.5
              onClicked: settingsPopup.untuck([modelData])
            }
          }
        }
      }

      Button {
        visible: tuck.tuckedIds.length > 1
        text: tuck.strings.t("settings.untuckAll")
        bordered: true
        enabled: !tuck.moving
        opacity: enabled ? 1 : 0.5
        onClicked: settingsPopup.untuck(tuck.tuckedIds.slice())
      }

      PlainText {
        width: parent.width
        text: tuck.strings.t("settings.hotkey")
        font.pixelSize: Style.font.caption
        opacity: 0.6
      }
    }
  }
}

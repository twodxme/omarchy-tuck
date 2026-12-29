// Adapted from Omarchy's plugins/bar/widgets/Tray.qml (MIT, © Basecamp/Omarchy contributors)
import QtQuick
import QtQuick.Controls
import Quickshell
import qs.Commons
import qs.Commons as Commons
import qs.Ui
import "AppIconModel.js" as AppIconModel

// An app's menu, drawn by Tuck with its submenus. Tuck.qml says which item
// and icon it belongs to and whether it's open; it closes through close().
PopupCard {
  id: appMenu
  required property Item tuck
  property var item: null
  // The PopupCard's anchorItem is the icon the menu belongs to.
  bar: tuck.bar
  owner: menuOwner

  readonly property color foreground: tuck.bar ? tuck.bar.foreground : Commons.Color.foreground
  readonly property string fontFamily: tuck.bar && tuck.bar.fontFamily ? tuck.bar.fontFamily : Style.font.family

  // PopupCard closes on an outside click through owner.close(). As with the
  // settings popup, the owner is this object rather than the widget, so the
  // bar never treats Tuck as a panel.
  readonly property QtObject menuOwner: QtObject {
    function close() { appMenu.tuck.closeAppMenu() }
  }

  // Submenus open inside this card: QsMenuEntry.display() needs Quickshell in
  // QApplication mode, which Omarchy's shell isn't. Each level keeps its own
  // opener, since a child entry is owned by its parent opener's model.
  property var submenuStack: []
  readonly property int submenuDepth: submenuStack.length
  readonly property string currentTitle: submenuDepth > 0 ? submenuStack[submenuDepth - 1].title : ""
  readonly property var currentChildren: submenuDepth > 0
    ? submenuStack[submenuDepth - 1].opener.children
    : rootOpener.children

  // Changing level rebuilds the rows at once, so the next row lands under a
  // pointer that hasn't moved. Row clicks are ignored for a beat afterwards,
  // so a double click on a submenu doesn't also fire the row behind it.
  property bool menuLevelSettling: false

  // The card's children are its content, so its helpers are properties.
  readonly property Component submenuOpenerComponent: Component { QsMenuOpener {} }

  readonly property Timer menuLevelSettleTimer: Timer {
    interval: 250
    onTriggered: appMenu.menuLevelSettling = false
  }

  function settleMenuLevel() {
    menuLevelSettling = true
    menuLevelSettleTimer.restart()
  }

  // Back to the root level, scrolled to the top. The stack is cleared before
  // anything is destroyed, and the deepest opener goes first: its entry is
  // owned by the one above.
  function reset() {
    menuLevelSettling = false
    menuLevelSettleTimer.stop()
    menuFlick.contentY = 0
    var openers = submenuStack
    submenuStack = []
    for (var i = openers.length - 1; i >= 0; i--) openers[i].opener.destroy()
  }

  function enterSubmenu(entry, title) {
    var opener = submenuOpenerComponent.createObject(appMenu, { menu: entry })
    if (!opener) return
    var stack = submenuStack.slice()
    stack.push({ opener: opener, title: title })
    submenuStack = stack
    settleMenuLevel()
  }

  function leaveSubmenu() {
    if (submenuStack.length === 0) return
    var stack = submenuStack.slice()
    var top = stack.pop()
    submenuStack = stack
    top.opener.destroy()
    settleMenuLevel()
  }

  readonly property QsMenuOpener rootOpener: QsMenuOpener {
    menu: appMenu.item ? appMenu.item.menu : null
  }

  // Reset only once the fade-out has finished, so a live submenu isn't
  // swapped for the root menu while it fades.
  onVisibleChanged: if (!visible) { reset(); tuck.appMenuFaded() }
  padding: Style.space(8)
  borderColor: Qt.rgba(foreground.r, foreground.g, foreground.b, 0.45)
  contentWidth: appMenu.fittedContentWidth(Style.space(232))
  contentHeight: appMenu.fittedContentHeight(menuHeaderHeight + menuColumn.implicitHeight, Style.space(420))

  // Column skips invisible children but keeps their height.
  readonly property int menuHeaderHeight: menuHeader.visible ? menuHeader.implicitHeight : 0

  Column {
    id: menuLayout
    anchors.fill: parent
    spacing: 0

    // A submenu's header names it and leads back out. It stays above the
    // scrolling rows so the way back is always in reach.
    Column {
      id: menuHeader
      visible: appMenu.submenuDepth > 0
      width: menuLayout.width
      spacing: 0

      Item {
        width: menuHeader.width
        implicitHeight: Style.space(30)

        Rectangle {
          anchors.fill: parent
          radius: Math.max(2, Style.cornerRadius)
          color: backMouse.containsMouse ? Style.hoverFillFor(appMenu.foreground, appMenu.foreground) : "transparent"
        }

        Text {
          anchors.verticalCenter: parent.verticalCenter
          anchors.left: parent.left
          width: Style.space(22)
          horizontalAlignment: Text.AlignHCenter
          textFormat: Text.PlainText
          // Back points against the reading direction.
          text: Commons.I18n.rightToLeft ? "\u203a" : "\u2039"
          color: appMenu.foreground
          font.family: appMenu.fontFamily
          font.pixelSize: Style.font.bodySmall
        }

        Text {
          textFormat: Text.PlainText
          anchors.verticalCenter: parent.verticalCenter
          anchors.left: parent.left
          anchors.leftMargin: Style.space(28)
          anchors.right: parent.right
          anchors.rightMargin: Style.space(10)
          text: AppIconModel.plainText(appMenu.currentTitle)
          color: appMenu.foreground
          font.family: appMenu.fontFamily
          font.pixelSize: Style.font.bodySmall
          elide: Text.ElideRight
        }

        MouseArea {
          id: backMouse
          anchors.fill: parent
          hoverEnabled: true
          cursorShape: Qt.PointingHandCursor
          onClicked: {
            if (appMenu.menuLevelSettling) return
            menuFlick.contentY = 0
            appMenu.leaveSubmenu()
          }
        }
      }

      Item {
        width: menuHeader.width
        implicitHeight: Style.space(11)

        Rectangle {
          anchors.left: parent.left
          anchors.leftMargin: Style.space(10)
          anchors.right: parent.right
          anchors.rightMargin: Style.space(10)
          anchors.verticalCenter: parent.verticalCenter
          height: 1
          color: Commons.Color.popups.border
          opacity: 0.45
        }
      }
    }

    Flickable {
      id: menuFlick
      width: menuLayout.width
      height: menuLayout.height - appMenu.menuHeaderHeight
      contentWidth: width
      contentHeight: menuColumn.implicitHeight
      clip: true
      boundsBehavior: Flickable.StopAtBounds
      flickableDirection: Flickable.VerticalFlick
      interactive: contentHeight > height

      ScrollBar.vertical: ScrollBar { policy: ScrollBar.AsNeeded }

      Column {
        id: menuColumn
        width: menuFlick.width
        spacing: 0

        Repeater {
          model: appMenu.currentChildren

          delegate: Item {
            id: menuRow
            required property var modelData
            required property int index

            readonly property string rowText: AppIconModel.plainText(modelData.text)
            readonly property string itemTitle: appMenu.item ? String(appMenu.item.title || appMenu.item.id || "") : ""
            readonly property bool hiddenRow: AppIconModel.menuRowHidden(appMenu.submenuDepth === 0, index, modelData, itemTitle)

            visible: !hiddenRow
            width: menuColumn.width
            implicitHeight: hiddenRow ? 0 : (modelData.isSeparator ? Style.space(11) : Style.space(30))
            opacity: modelData.enabled ? 1.0 : 0.45

            Rectangle {
              visible: menuRow.modelData.isSeparator
              anchors.left: parent.left
              anchors.leftMargin: Style.space(10)
              anchors.right: parent.right
              anchors.rightMargin: Style.space(10)
              anchors.verticalCenter: parent.verticalCenter
              height: 1
              color: Commons.Color.popups.border
              opacity: 0.45
            }

            Rectangle {
              visible: !menuRow.modelData.isSeparator
              anchors.fill: parent
              radius: Math.max(2, Style.cornerRadius)
              color: rowMouse.containsMouse && menuRow.modelData.enabled ? Style.hoverFillFor(appMenu.foreground, appMenu.foreground) : "transparent"
            }

            // Check mark for check and radio entries.
            Text {
              textFormat: Text.PlainText
              visible: !menuRow.modelData.isSeparator && menuRow.modelData.buttonType !== QsMenuButtonType.None
              anchors.verticalCenter: parent.verticalCenter
              anchors.left: parent.left
              width: Style.space(22)
              horizontalAlignment: Text.AlignHCenter
              text: menuRow.modelData.checkState === Qt.Checked ? "\uf00c" : ""
              color: appMenu.foreground
              font.family: appMenu.fontFamily
              font.pixelSize: Style.font.bodySmall
            }

            Image {
              id: menuIcon
              visible: !menuRow.modelData.isSeparator && String(menuRow.modelData.icon || "") !== ""
              anchors.verticalCenter: parent.verticalCenter
              anchors.left: parent.left
              anchors.leftMargin: Style.space(24)
              width: Style.space(16)
              height: Style.space(16)
              fillMode: Image.PreserveAspectFit
              // Decoded at physical pixels, so PNG icons stay sharp on HiDPI.
              sourceSize.width: width * Screen.devicePixelRatio
              sourceSize.height: height * Screen.devicePixelRatio
              source: menuRow.modelData.icon
            }

            Text {
              textFormat: Text.PlainText
              visible: !menuRow.modelData.isSeparator
              anchors.verticalCenter: parent.verticalCenter
              anchors.left: parent.left
              anchors.leftMargin: menuIcon.visible ? Style.space(46) : Style.space(28)
              anchors.right: submenuGlyph.left
              anchors.rightMargin: Style.space(8)
              text: menuRow.rowText
              color: appMenu.foreground
              font.family: appMenu.fontFamily
              font.pixelSize: Style.font.bodySmall
              elide: Text.ElideRight
            }

            Text {
              id: submenuGlyph
              visible: !menuRow.modelData.isSeparator && menuRow.modelData.hasChildren
              anchors.verticalCenter: parent.verticalCenter
              anchors.right: parent.right
              anchors.rightMargin: Style.space(10)
              textFormat: Text.PlainText
              text: Commons.I18n.rightToLeft ? "\u2039" : "\u203a"
              color: appMenu.foreground
              font.family: appMenu.fontFamily
              font.pixelSize: Style.font.bodySmall
            }

            MouseArea {
              id: rowMouse
              anchors.fill: parent
              hoverEnabled: true
              enabled: !menuRow.modelData.isSeparator && menuRow.modelData.enabled
              cursorShape: enabled ? Qt.PointingHandCursor : Qt.ArrowCursor
              onClicked: {
                if (appMenu.menuLevelSettling) return
                if (menuRow.modelData.hasChildren) {
                  // Before the model swap, which destroys this row at once.
                  menuFlick.contentY = 0
                  appMenu.enterSubmenu(menuRow.modelData, menuRow.rowText)
                } else {
                  menuRow.modelData.triggered()
                  appMenu.close()
                }
              }
            }
          }
        }
      }
    }
  }
}

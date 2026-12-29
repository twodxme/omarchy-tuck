import QtQuick

// A 1 px line across the bar, solid or dashed, faint in the bar's text color.
Item {
  id: line
  property bool dashed: false
  property bool vertical: false
  property color color
  // How far it reaches across the bar.
  property real length: 0

  implicitWidth: vertical ? length : 1
  implicitHeight: vertical ? 1 : length
  width: implicitWidth
  height: implicitHeight
  opacity: 0.35

  Rectangle {
    anchors.fill: parent
    color: line.color
    visible: !line.dashed
  }

  Repeater {
    // Whole dashes only, 3 px with 2 px gaps, centered.
    model: line.dashed ? Math.floor((line.length + 2) / 5) : 0

    delegate: Rectangle {
      required property int index
      readonly property real at: Math.floor((line.length - (Math.floor((line.length + 2) / 5) * 5 - 2)) / 2) + index * 5
      x: line.vertical ? at : 0
      y: line.vertical ? 0 : at
      width: line.vertical ? 3 : 1
      height: line.vertical ? 1 : 3
      color: line.color
    }
  }
}

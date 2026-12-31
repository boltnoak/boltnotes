import QtQuick
import QtQuick.Controls
import QtQuick.Layouts
import BoltNotes

Button {
    id: featuredBtn
    property int index
    required property string faIcon

    Layout.alignment: Qt.AlignHCenter
    Layout.preferredHeight: 36
    leftPadding: 8
    rightPadding: 8

    contentItem: RowLayout {
        spacing: 5
        Text {
            text: featuredBtn.faIcon
            font.family: Theme.faSolid.name
            font.weight: 900
            font.pointSize: 18
            color: Theme.text
            horizontalAlignment: Text.AlignHCenter
            verticalAlignment: Text.AlignVCenter
            Behavior on color { ColorAnimation { duration: 150 } }
        }
        Text {
            text: featuredBtn.text
            font.family: Theme.montserrat.name
            font.weight: 690
            font.pointSize: 16
            color: Theme.text
            horizontalAlignment: Text.AlignHCenter
            verticalAlignment: Text.AlignVCenter
            Behavior on color { ColorAnimation { duration: 150 } }
        }
    }

    onClicked: featureds.currentIndex = index

    background: Rectangle {
        color: featuredBtn.hovered ? Theme.btn : Qt.alpha(Theme.btn, 0)
        Behavior on color { ColorAnimation { duration: 150 } }
        radius: 7
        
        Rectangle {
            height: 4
            anchors.bottom: parent.bottom
            anchors.left: parent.left
            anchors.right: parent.right
            anchors.topMargin: 8
            anchors.leftMargin: featuredBtn.hovered ? 0 : 8
            anchors.rightMargin: featuredBtn.hovered ? 0 : 8
            Behavior on anchors.leftMargin { NumberAnimation { duration: 75 } }
            Behavior on anchors.rightMargin { NumberAnimation { duration: 75 } }
            color: featureds.currentIndex === index ? Theme.text : Qt.alpha(Theme.text, 0)
            Behavior on color { ColorAnimation { duration: 150 } }
            radius: 7
        }
    }

    HoverHandler { cursorShape: Qt.PointingHandCursor }
}
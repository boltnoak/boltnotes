import QtQuick
import QtQuick.Controls
import QtQuick.Layouts


Button {
    id: shellBtn
    property int index

    Layout.alignment: Qt.AlignHCenter
    Layout.preferredWidth: 56
    Layout.preferredHeight: 56

    contentItem: Text {
        text: shellBtn.text
        font.family: Theme.faSolid.name
        font.weight: 900
        font.pointSize: 20
        color: pages.currentIndex === index ? Theme.bg : Theme.text
        horizontalAlignment: Text.AlignHCenter
        verticalAlignment: Text.AlignVCenter
        Behavior on color { ColorAnimation { duration: 150 } }
    }

    onClicked: pages.currentIndex = index

    background: Rectangle {
        color: pages.currentIndex === index ? Theme.textGrayLight : Theme.btn
        radius: 22
        Behavior on color { ColorAnimation { duration: 150 } }
    }
    HoverHandler { cursorShape: Qt.PointingHandCursor }
}
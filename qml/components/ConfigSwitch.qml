import QtQuick
import QtQuick.Controls
import QtQuick.Effects
import BoltNotes

Switch {
    id: toggle
    required property string key

    checked: Config.configRead(key) === "true"
    onToggled: Config.configSave(key, checked ? "true" : "false")

    topPadding: 0
    bottomPadding: 0
    Rectangle {
        id: mask
        x: toggleIndicator.x
        y: toggleIndicator.y
        width: toggleIndicator.width
        height: toggleIndicator.height
        radius: toggleIndicator.radius
        visible: false
        layer.enabled: true
    }
    indicator: Rectangle {
        id: toggleIndicator
        implicitWidth: 50
        implicitHeight: 26
        radius: height / 2
        y: (toggle.height - height) / 2
        gradient: Gradient {
            GradientStop {
                position: 0.0; color: toggle.checked ? Theme.coloredBtnHover : Theme.btnHover
                Behavior on color { ColorAnimation { duration: 100 } }
            }
            GradientStop {
                position: 1.0; color: toggle.checked ? Theme.coloredBtnHoverGlow : Theme.btnHoverGlow
                Behavior on color { ColorAnimation { duration: 100 } }
            }
        }

        Rectangle {
            width: 18
            height: 18
            radius: width / 2
            anchors.verticalCenter: parent.verticalCenter
            x: toggle.checked ? parent.width - width - 4 : 4
            color: toggle.checked ? Theme.coloredBtnText : Theme.textGrayDark

            Behavior on x { NumberAnimation { duration: 100 } }
        }
        Rectangle {
            anchors.top: parent.top
            anchors.left: parent.left
            anchors.right: parent.right
            height: 3
            color: toggle.checked ? Theme.coloredBtnHoverGlow : Theme.btnHoverGlow
            Behavior on color { ColorAnimation { duration: 100 } }
        }
        layer.enabled: true
        layer.effect: MultiEffect {
            maskEnabled: true
            maskSource: mask
            maskThresholdMin: 0.5
            maskSpreadAtMin: 1.0
            autoPaddingEnabled: false
        }
    }
    contentItem: Text {
        text: toggle.text
        color: Theme.text
        font.family: Theme.montserrat.name
        font.pointSize: 15
        font.weight: 550
        leftPadding: toggle.indicator.width + toggle.spacing
        verticalAlignment: Text.AlignVCenter
        Behavior on color { ColorAnimation { duration: 100 } }
    }
    HoverHandler {
        cursorShape: Qt.PointingHandCursor
    }
}
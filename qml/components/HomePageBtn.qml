import QtQuick
import QtQuick.Layouts
import QtQuick.Effects
import BoltNotes

Rectangle {
    id: card
    default property alias content: column.data
    signal clicked()

    Rectangle {
        id: mask
        anchors.fill: parent
        radius: card.radius
        visible: false
        layer.enabled: true
    }

    radius: 8
    layer.enabled: true
    layer.effect: MultiEffect {
        maskEnabled: true
        maskSource: mask
        maskThresholdMin: 0.5
        maskSpreadAtMin: 1.0
        autoPaddingEnabled: false
    }
    gradient: Gradient {
        GradientStop { position: 0.0; color: Theme.isDark ? Theme.tab : Theme.tabHover }
        GradientStop { position: 1.0; color: Theme.btn }
    }
    Layout.preferredHeight: 35

    property var icons: []

    Item {
        anchors.fill: parent
        clip: true

        Grid {
            id: grid
            property int cell: 56
            columns: Math.ceil(Math.hypot(card.width, card.height) / 60) + 1
            anchors.centerIn: parent
            rotation: -20
            spacing: 12

            Repeater {
                model: grid.columns * grid.columns
                Text {
                    required property int index
                    text: card.icons[(index + Math.floor(index / grid.columns)) % card.icons.length] ?? ""
                    font.family: Theme.faSolid.name
                    font.weight: 900
                    font.pointSize: 36
                    width: 48
                    height: 48
                    horizontalAlignment: Text.AlignHCenter
                    color: Theme.btn
                }
            }
        }
    }

    ColumnLayout { id: column; anchors.centerIn: parent; spacing: -8 }

    TapHandler { onTapped: card.clicked() }
    HoverHandler { cursorShape: Qt.PointingHandCursor }
    Behavior on gradient { ColorAnimation { duration: 150 } }
}
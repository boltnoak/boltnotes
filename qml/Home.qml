import QtQuick
import QtQuick.Controls
import QtQuick.Layouts
import QtQuick.Effects
import BoltNotes

ApplicationWindow {
    id: window

    FontLoader {
        id: montserrat
        source: "../fonts/montserrat.ttf"
    }
    font.family: montserrat.name
    font.pointSize: 14

    property int radiusValue: visibility === Window.Maximized ? 0 : 5
    flags: Qt.Window | Qt.FramelessWindowHint
    title: "BoltNotes"
    height: 600
    width: 1100
    visible: true
    color: "transparent"

    background: Rectangle {
        color: Theme.bg
        radius: window.radiusValue
    }
    
    header: Rectangle {
        implicitHeight: 42
        color: Theme.tab
        topLeftRadius: window.radiusValue
        topRightRadius: window.radiusValue

        DragHandler {
            target: null
            onActiveChanged: if (active) { window.startSystemMove() }
        }

        Text {
            text: "BOLTNOTES"
            color: Theme.text
            font.family: montserrat.name
            font.weight: 800
            font.pointSize: 15
            anchors.verticalCenter: parent.verticalCenter
            leftPadding: 12
        }
        RowLayout {
            anchors.top: parent.top
            anchors.bottom: parent.bottom
            anchors.right: parent.right
            spacing: 0

            Button {
                id: minimize
                Layout.fillHeight: true
                Layout.preferredWidth: 53
                icon.width: 22
                icon.height: 22
                icon.color: Theme.text
                icon.name: "window-minimize-symbolic"
                onClicked: window.showMinimized()
                background: Rectangle {
                    color: minimize.hovered ? Theme.btn : Qt.alpha(Theme.btn, 0)
                    Behavior on color { ColorAnimation { duration: 150 } }
                }
                HoverHandler { cursorShape: Qt.PointingHandCursor }
            }
            Button {
                id: maximize
                Layout.fillHeight: true
                Layout.preferredWidth: 53
                icon.width: 22
                icon.height: 22
                icon.color: Theme.text
                icon.name: window.visibility === Window.Maximized
                        ? "window-restore-symbolic" : "window-maximize-symbolic"
                onClicked: window.visibility === Window.Maximized
                        ? window.showNormal() : window.showMaximized()
                background: Rectangle {
                    color: maximize.hovered ? Theme.btn : Qt.alpha(Theme.btn, 0)
                    Behavior on color { ColorAnimation { duration: 150 } }
                }
                HoverHandler { cursorShape: Qt.PointingHandCursor }
            }
            Button {
                id: close
                Layout.fillHeight: true
                Layout.preferredWidth: 53
                icon.width: 22
                icon.height: 22
                icon.name: "window-close-symbolic"
                icon.color: Theme.text
                onClicked: window.close()
                background: Rectangle {
                    color: close.hovered ? "red" : Qt.alpha(Theme.btn, 0)
                    Behavior on color { ColorAnimation { duration: 150 } }
                    topRightRadius: window.radiusValue
                }
                HoverHandler { cursorShape: Qt.PointingHandCursor }
            }
        }
    }

    RowLayout {
        anchors.fill: parent
        spacing: 0

        Rectangle {
            Layout.fillHeight: true
            Layout.preferredWidth: 75
            color: Theme.tab
            bottomLeftRadius: window.radiusValue

            ColumnLayout {
                anchors.fill: parent
                anchors.topMargin: 0
                anchors.bottomMargin: 12
                spacing: 8

                ShellButton {
                    text: "\uf11b"
                    index: 4
                }
                ShellButton {
                    text: "\uf249"
                    index: 3
                }
                ShellButton {
                    text: "F"
                    index: 2
                }
                Item { Layout.fillHeight: true }
                ShellButton {
                    text: "\uf013"
                    index: 1
                }
                ShellButton {
                    text: "\uf015"
                    index: 0
                }
            }
        }
        StackLayout {
            id: pages
            Layout.fillWidth: true
            Layout.fillHeight: true
            Layout.margins: 13

            HomePage { onOpenPage: (index) => pages.currentIndex = index }
            ConfigPage {}
            FortnitePage {}
            NotesPage {}
            GamesPage {}
        }
    }
}
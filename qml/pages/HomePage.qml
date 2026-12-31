import QtQuick
import QtQuick.Controls
import QtQuick.Layouts

Item {
    id: root
    signal openPage(int index)

    ColumnLayout {
        anchors.fill: parent
        spacing: 12
        RowLayout {
            spacing: 13

            HomePageBtn {
                Label {
                    text: qsTrId("backlogof")
                    color: Theme.text
                    font.pointSize: 23
                    font.weight: 300
                    Layout.alignment: Qt.AlignHCenter
                }
                Label {
                    text: qsTrId("ofgames")
                    color: Theme.text
                    font.pointSize: 40
                    font.weight: 900
                    font.letterSpacing: 1
                    Layout.alignment: Qt.AlignHCenter
                }

                Layout.fillWidth: true
                Layout.fillHeight: true
                icons: ["\uf091", "\uf11b"]
                onClicked: root.openPage(4)
            }
            HomePageBtn {
                Label {
                    text: qsTrId("notes-caps")
                    color: Theme.text
                    font.pointSize: 45
                    font.weight: 400
                    Layout.alignment: Qt.AlignHCenter
                }

                Layout.fillWidth: true
                Layout.fillHeight: true
                icons: ["\uf249", "\uf303"]
                onClicked: root.openPage(3)
                }
            HomePageBtn {
                Layout.fillWidth: true
                Layout.fillHeight: true
                icons: ["\uf521", "\ue19b"]
                onClicked: root.openPage(2)
            }
        }

        ColumnLayout {
            spacing: 17

            Rectangle {
                Layout.preferredHeight: 30 
                Layout.fillWidth: true
                Layout.alignment: Qt.AlignHCenter
                color: "transparent"

                RowLayout {
                    anchors.horizontalCenter: parent.horizontalCenter
                    anchors.top: parent.top
                    anchors.bottom: parent.bottom
                    anchors.bottomMargin: 12
                    spacing: 5

                    HomeFeaturedBtn { text: qsTrId("playing-now"); faIcon: "\uf11b"; index: 0 }
                    HomeFeaturedBtn { text: qsTrId("fn-fast-edit"); faIcon: "\uf682"; index: 1 }
                }
            }
            StackLayout {
                id: featureds
                Layout.fillWidth: true
                Layout.fillHeight: true

                PlayingNow {}
                FNFastEdit {}
            }
        }
    }
}
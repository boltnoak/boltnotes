import QtQuick
import QtQuick.Layouts
import QtQuick.Controls
import QtQuick.Effects

Item {
    RowLayout {
        anchors.fill: parent
        spacing: 12

        ColumnLayout {
            Layout.fillWidth: true
            Layout.fillHeight: true
            Layout.alignment: Qt.AlignTop
            Layout.preferredWidth: 4
            Layout.maximumWidth: Math.min(450, parent.width * 0.35)

            Label {
                Layout.fillWidth: true
                text: "Infinite | Season 1"
                color: "#141414"
                font.family: Theme.montserrat.name
                font.variableAxes: { "wght": 775 }
                font.pixelSize: window.height * 0.038
                horizontalAlignment: Text.AlignHCenter
                verticalAlignment: Text.AlignVCenter
                leftPadding: 10
                rightPadding: 10
                topPadding: 10
                bottomPadding: 14
                

                background: Rectangle {
                    anchors.fill: parent
                    radius: 10
                    color: Theme.blue

                    Rectangle {
                        anchors.fill: parent
                        anchors.bottomMargin: 4
                        radius: 10
                        gradient: Gradient {
                            GradientStop { position: 0.0; color: Theme.blue }
                            GradientStop { position: 1.0; color: Theme.blueLight }
                        }
                    }
                }
            }
        }

        Item {
            Layout.fillWidth: true
            Layout.fillHeight: true

            Rectangle {
                id: mask
                anchors.fill: parent
                radius: 10
                visible: false
                layer.enabled: true
            }

            Item {
                anchors.fill: mask

                Image {
                    id: bgImage
                    anchors.fill: parent
                    anchors.bottomMargin: -parent.height * 0.1625
                    source: Config.assetsUrl("Fortnite/Assets/is1.webp")
                    fillMode: Image.PreserveAspectCrop
                    asynchronous: true
                }

                Label {
                    id: legalLabel
                    anchors.bottom: parent.bottom
                    anchors.left: parent.left
                    anchors.right: parent.right
                    leftPadding: 8
                    rightPadding: 8
                    topPadding: 6
                    bottomPadding: 5

                    text: "Portions of the materials used are trademarks and/or copyrighted works of Epic Games, Inc. All rights reserved by Epic. This material is not official and is not endorsed by Epic"
                    wrapMode: Text.WordWrap
                    color: "#D2D2D2"
                    font.family: Theme.montserrat.name
                    font.pixelSize: window.height * 0.01875
                    font.variableAxes: ({ "wght": 550 })

                    background: Item {
                        clip: true

                        MultiEffect {
                            anchors.fill: parent
                            blurEnabled: true
                            blur: 1.0
                            blurMax: 24
                            autoPaddingEnabled: false
                            source: ShaderEffectSource {
                                sourceItem: bgImage
                                sourceRect: Qt.rect(
                                    legalLabel.x - bgImage.x,
                                    legalLabel.y - bgImage.y,
                                    legalLabel.width,
                                    legalLabel.height
                                )
                            }
                        }

                        Rectangle {
                            anchors.fill: parent
                            color: Qt.alpha("#000", 0.6)
                        }
                    }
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
        }
    }
}
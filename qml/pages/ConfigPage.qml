import QtQuick
import QtQuick.Controls
import QtQuick.Layouts

Item {
    Layout.fillWidth: true
    Layout.fillHeight: true
    ColumnLayout {
        anchors.top: parent.top
        anchors.left: parent.left
        spacing: 10
        ConfigSwitch {
            key: "dark"
            text: Theme.isDark ? "Escuro" : "Claro"
            onToggled: Theme.isDark = checked
        }
        ConfigSwitch { key: "test"; text: "Teste" }
        Button { text: "English"; onClicked: Config.setLanguage("en") }
        Button { text: "Português"; onClicked: Config.setLanguage("pt_BR") }
    }
}
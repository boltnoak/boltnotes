pragma Singleton
import QtQuick

QtObject {
    property bool isDark: Config.configRead("dark") === "true"

    /// FONTS ///
    readonly property FontLoader montserrat: FontLoader { source: "../fonts/montserrat.ttf" }
    readonly property FontLoader faSolid: FontLoader { source: "../fonts/fa-solid.otf" }
    readonly property FontLoader faRegular: FontLoader { source: "../fonts/fa-regular.otf" }
    readonly property FontLoader faBrands: FontLoader { source: "../fonts/fa-brands.otf" }

    property color bg: isDark ? "#050505" : "#FFF"

    /// TABS ///
    property color tab: isDark ? "#080808" : "#D7D7D7"
    property color tabHover: isDark ? "#0C0C0C" : "#E1E1E1"
    property color tabActive: isDark ? "#0E0E0E" : "#EBEBEB"

    /// BUTTONS ///
    property color btn: isDark ? "#141414" : "#E1E1E1"
    property color btnHover: isDark ? "#191919" : "#E6E6E6"
    property color btnGlow: isDark ? "#212121" : "#F5F5F5"
    property color btnHoverGlow: isDark ? "#282828" : "#FFF"

    property color coloredBtn: isDark ? "#1496FF" : "#0087FF"
    property color coloredBtnHover: "#14AAFF"
    property color coloredBtnGlow: isDark ? "#32B4FF" : "#14AAFF"
    property color coloredBtnHoverGlow: "#46BEFF"
    property color coloredBtnText: "#004B78"

    /// COLORS ///
    property color green: "#009646"
    property color blue: "#1496FF"
    property color yellow: "#fABE00"
    property color orange: "#FA8232"
    property color red: "#FF4646"

    property color greenLight: "#00C85A"
    property color blueLight: "#14B4FF"
    property color yellowLight: "#FFD732"
    property color orangeLight: "#FAA532"
    property color redLight: "#FF5A5A"

    /// TEXT ///
    property color text: isDark ? "#FFF" : "#000"
    property color textGray: isDark ? "#969696" : "#7D7D7D"
    property color textGrayLight: isDark ? "#D2D2D2" : "#4B4B4B"
    property color textGrayDark: isDark ? "#505050" : "#CDCDCD"
    property color textGreen: "#00461E"
    property color textBlue: "#005A96"
    property color textYellow: "#BE8200"
    property color textOrange: "#A04600"
    property color textRed: "#9B2323"


    Behavior on bg { ColorAnimation { duration: 150; easing.type: Easing.InOutQuad } }
    Behavior on btn { ColorAnimation { duration: 150; easing.type: Easing.InOutQuad } }
    Behavior on btnHover { ColorAnimation { duration: 150; easing.type: Easing.InOutQuad } }
    Behavior on btnGlow { ColorAnimation { duration: 150; easing.type: Easing.InOutQuad } }
    Behavior on btnHoverGlow { ColorAnimation { duration: 150; easing.type: Easing.InOutQuad } }
    Behavior on coloredBtn { ColorAnimation { duration: 150; easing.type: Easing.InOutQuad } }
    Behavior on coloredBtnHover { ColorAnimation { duration: 150; easing.type: Easing.InOutQuad } }
    Behavior on coloredBtnGlow { ColorAnimation { duration: 150; easing.type: Easing.InOutQuad } }
    Behavior on coloredBtnHoverGlow { ColorAnimation { duration: 150; easing.type: Easing.InOutQuad } }
}
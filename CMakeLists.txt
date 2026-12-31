cmake_minimum_required(VERSION 3.21)
project(boltnotes LANGUAGES CXX)

find_package(Qt6 REQUIRED COMPONENTS Gui Quick LinguistTools)
qt_standard_project_setup(REQUIRES 6.5
    I18N_SOURCE_LANGUAGE en
    I18N_TRANSLATED_LANGUAGES pt_BR en
)

set(CMAKE_CXX_STANDARD 20)
qt_add_executable(boltnotes main.cpp)
set_target_properties(boltnotes PROPERTIES WIN32_EXECUTABLE TRUE)
target_include_directories(boltnotes PRIVATE ${CMAKE_CURRENT_SOURCE_DIR})
qt_policy(SET QTP0004 NEW)
set_source_files_properties(qml/Theme.qml PROPERTIES QT_QML_SINGLETON_TYPE TRUE)

qt_add_qml_module(boltnotes
    URI BoltNotes
    VERSION 1.0

    SOURCES
        config.h
        config.cpp

    QML_FILES
        qml/Home.qml
        qml/Theme.qml

        qml/pages/HomePage.qml
        qml/pages/GamesPage.qml
        qml/pages/NotesPage.qml
        qml/pages/FortnitePage.qml
        qml/pages/ConfigPage.qml

        qml/components/ConfigSwitch.qml
        qml/components/ShellButton.qml
        qml/components/HomePageBtn.qml
        qml/components/HomeFeaturedBtn.qml

        qml/featureds/PlayingNow.qml
        qml/featureds/FNFastEdit.qml

    RESOURCES
        fonts/montserrat.ttf
        fonts/fa-solid.otf
        fonts/fa-brands.otf
        fonts/fa-regular.otf
)
qt_add_translations(boltnotes)

install(TARGETS boltnotes RUNTIME DESTINATION bin)
target_link_libraries(boltnotes PRIVATE Qt6::Gui Qt6::Quick)
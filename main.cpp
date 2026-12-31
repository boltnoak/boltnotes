#include <QGuiApplication>
#include <QQmlApplicationEngine>
#include <QTranslator>
#include <QLocale>

int main(int argc, char *argv[]) {
    qputenv("QT_PLUGIN_PATH", ".");
    QGuiApplication app(argc, argv);

    QTranslator tradutor;
    if (tradutor.load(QLocale(), "boltnotes", "_", ":/i18n"))
        app.installTranslator(&tradutor);

    QQmlApplicationEngine engine;
    engine.loadFromModule("BoltNotes", "Home");

    return app.exec();
}
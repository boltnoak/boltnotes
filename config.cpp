#include "config.h"
#include <QDir>
#include <QFile>
#include <QSaveFile>
#include <QJsonDocument>
#include <QCoreApplication>
#include <QQmlEngine>

QString Config::configRead(const QString &key) const {
    return data[key].toString();
};

void Config::configSave(const QString &key, const QString &value) {
    data[key] = value;

    QString folder = QDir::homePath() + "/.boltnotes";
    QDir().mkpath(folder);

    QSaveFile file(folder + "/config.json");
    if (!file.open(QIODevice::WriteOnly))
        return;

    file.write(QJsonDocument(data).toJson());
    file.commit();
};

void Config::configLoad() {
    QFile file(QDir::homePath() + "/.boltnotes/config.json");

    if (!file.open(QIODevice::ReadOnly))
        return;

    data = QJsonDocument::fromJson(file.readAll()).object();
};

void Config::setLanguage(const QString &lang) {
    QCoreApplication::removeTranslator(&translator);

    if (translator.load(":/i18n/boltnotes_" + lang + ".qm"))
        QCoreApplication::installTranslator(&translator);

    configSave("language", lang);
    qmlEngine(this)->retranslate();
}
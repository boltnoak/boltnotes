#pragma once
#include <QObject>
#include <QDir>
#include <QUrl>
#include <QJsonObject>
#include <QtQml/qqmlregistration.h>
#include <QTranslator>

class Config : public QObject {
    Q_OBJECT
    QML_ELEMENT
    QML_SINGLETON

public:
    Config() { configLoad(); }

    Q_INVOKABLE QString configRead(const QString &key) const;
    Q_INVOKABLE void configSave(const QString &key, const QString &value);
    Q_INVOKABLE QUrl assetsUrl(const QString &relativePath) const {
        QString fullPath = QDir::homePath() + "/.boltnotes/" + relativePath;
        return QUrl::fromLocalFile(fullPath);
    };
    Q_INVOKABLE void setLanguage(const QString &lang);

private:
    QJsonObject data;
    QTranslator translator;
    void configLoad();
};
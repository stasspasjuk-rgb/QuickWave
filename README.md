<div align="center">

<img src="media/logo.svg" width="78" alt="">

# QuickWave

**Персональная волна в Spotify Desktop**

Выберите любимых артистов и жанры. Слушайте знакомые треки, открывайте новые и меняйте настроение на ходу.

![Версия 3.0.2](https://img.shields.io/badge/release-3.0.2-ccadff?style=flat-square&labelColor=25232e)
![Spicetify Custom App](https://img.shields.io/badge/Spicetify-Custom_App-ffac79?style=flat-square&labelColor=25232e)
![Русский и английский](https://img.shields.io/badge/интерфейс-RU_·_EN-93e6c6?style=flat-square&labelColor=25232e)

<a href="media/QuickWave-Demo.mp4"><img src="media/preview.gif" width="768" alt="Анимированная волна QuickWave. Нажмите, чтобы открыть видео"></a>

**[Смотреть видео · 20 секунд](media/QuickWave-Demo.mp4)**　·　[Скачать MP4](https://raw.githubusercontent.com/stasspasjuk-rgb/QuickWave/feature/quickwave-3/media/QuickWave-Demo.mp4)　·　[Установка](#установка)　·　[Что нового](CHANGELOG.md)

<sub>Интерфейс 3.0.1 в Chrome с тестовым профилем Spotify. Для ролика написана отдельная музыка.</sub>

</div>

## С чего начать

1. Откройте **QuickWave** в боковой панели Spotify и выберите хотя бы трёх исполнителей.
2. Отметьте любимые жанры, выберите языки и задайте долю новой музыки. После настройки волна запустится сама.
3. Нажмите **Настроить**, чтобы сменить настроение или сузить подбор до конкретного жанра. Через лупу можно запустить волну по одной песне.

<p align="center">
  <img src="media/genres.png" width="49%" alt="Выбор любимых жанров">
  <img src="media/settings.png" width="49%" alt="Настроение, характер музыки и жанры активной волны">
</p>

## Какой будет волна

| Режим | Что услышите | Цель подбора |
| --- | --- | --- |
| **Баланс** | Знакомые песни вперемешку с открытиями | По умолчанию 50 на 50. Пропорцию задаёт ползунок |
| **Знакомое** | Любимые артисты, избранное и история | 88% знакомой музыки |
| **Открытия** | Больше новых имён и записей | 88% новой музыки |

К знакомой музыке относятся и новые для вас треки любимых исполнителей. Реальные доли зависят от того, сколько подходящих записей доступно в Spotify.

**Лайк** усиливает похожую музыку. **Дизлайк** исключает запись. Быстрый пропуск немного снижает её оценку, а прослушивание от 75% усиливает интерес к похожим трекам. Модель учится локально. Обучение можно отключить в настройках.

**Защита от повторов** учитывает очередь и последние 100 воспроизведений. QuickWave сверяет Spotify ID, доступный ISRC, название и артиста. Если подходящие треки закончились, приложение предложит изменить фильтры. По умолчанию оно исключает и Explicit, и записи без подтверждённой маркировки.

## Установка

**Скачать QuickWave 3.0.2**　[Windows](https://github.com/stasspasjuk-rgb/QuickWave/releases/download/v3.0.2/QuickWave-Setup.exe) · [macOS](https://github.com/stasspasjuk-rgb/QuickWave/releases/download/v3.0.2/QuickWave-macOS.zip) · [Linux](https://github.com/stasspasjuk-rgb/QuickWave/releases/download/v3.0.2/QuickWave-Linux.zip) · [SHA-256](https://github.com/stasspasjuk-rgb/QuickWave/releases/download/v3.0.2/SHA256SUMS.txt)

### Windows

**Начиная со сборки 3.0.2** мастер умеет обновлять резервную копию после перехода на Spotify 1.3.14.3042 с Spicetify 2.46.7. Эта связка проверена на копии профиля и выходит за официальный диапазон Spicetify.

Чтобы включить автообновление, отметьте **Автообновление и восстановление** и нажмите **Установить QuickWave**. Задача Windows раз в час проверяет стабильные релизы QuickWave, сверяет SHA-256 и восстанавливает файлы, когда Spotify закрыт. Чтобы отключить её, снимите галочку и нажмите **Восстановить**. Удаление QuickWave также удаляет задачу. Журнал находится в `%LOCALAPPDATA%\QuickWave\maintenance.log`. Настройка уведомлений внутри Spotify управляет только сообщениями о новых версиях.

1. Установите [Spotify Desktop](https://www.spotify.com/download/windows/), откройте приложение и войдите в аккаунт.
2. Запустите **QuickWave-Setup.exe** и нажмите **Установить QuickWave**.
3. Дождитесь перезапуска Spotify. При необходимости мастер скачает Spicetify из официального репозитория.

<details>
<summary><strong>Окно установки, совместимость и восстановление</strong></summary>

<p align="center"><img src="media/setup.png" width="480" alt="Установщик QuickWave для Windows"></p>

Требуются .NET Framework 4.8 и Windows PowerShell 5.1. Установщик не подписан. Для новой установки мастер проверяет совместимость Spotify с CLI. Для уже настроенной пары учитывает версию резервной копии. Если Spotify обновился, откройте мастер и выберите **Восстановить**.

Мастер регистрирует обработчик `quickwave://` для текущего пользователя и убирает старую задачу QuickWave Updater от 2.5.3. Резервные копии хранятся в `QuickWaveBackups` рядом с конфигурацией Spicetify. Удаление доступно в том же окне.

</details>

### macOS и Linux

Настройте [Spicetify](https://spicetify.app/docs/getting-started). Распакуйте **QuickWave-macOS.zip** или **QuickWave-Linux.zip**. В папке с `install.sh` выполните команду

```sh
sh install.sh
```

Для восстановления используйте `sh install.sh repair`, для удаления — `sh install.sh remove`. Установка на этих системах ещё не проверена.

<details>
<summary><strong>Установка из исходников без GitHub Actions</strong></summary>

Скачайте [ZIP этой ветки](https://github.com/stasspasjuk-rgb/QuickWave/archive/refs/heads/feature/quickwave-3.zip). Внутри уже есть готовая папка `quickwave`. Скопируйте её в `CustomApps` рядом с файлом конфигурации, путь к которому показывает `spicetify -c`. При использовании отдельного архива QuickWave-CustomApp.zip сначала сверьте SHA-256 с [release.json](release.json).

```sh
spicetify config custom_apps quickwave
spicetify apply
```

При ручной установке кнопки обновления и восстановления Windows требуют отдельной установки мастера.

</details>

## Разработка

Исходники находятся в [src](src). Для сборки и проверки нужен Node.js 24.

```sh
node build.mjs
node --test tests/*.mjs
node package.mjs
```

На Windows запустите `./installer/release.ps1` из корня проекта в PowerShell 7, чтобы собрать установщик и архивы в `dist`.

[Архитектура и ограничения](docs/Wiki.md) · [Результаты тестов](docs/Verification.md) · [Сообщить об ошибке](https://github.com/stasspasjuk-rgb/QuickWave/issues/new)

<sub>QuickWave — независимое приложение для Spicetify. Доступность источников музыки зависит от версии клиента и аккаунта Spotify.</sub>

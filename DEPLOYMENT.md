# ODD SHOP — эксплуатация инфраструктуры

Актуальность: 17 декабря 2026 года.
Репозиторий: Natalie897/oddshop.

## 1. Архитектура

Production: https://oddshop.ru

- VPS Beget: Ubuntu 24.04 LTS.
- 2 CPU, 4 GB RAM, 40 GB NVMe.
- Frontend: React, TypeScript, Vite.
- Backend: Express, TypeScript, Prisma.
- Database: PostgreSQL 16.
- Reverse proxy и HTTPS: Caddy.
- Контейнеризация: Docker Compose.
- CI/CD: GitHub Actions и GHCR.

PostgreSQL не доступен извне.
SSH работает по ключам.
Парольная авторизация и SSH-вход root отключены.
WWW перенаправляется на основной домен.

### Расположение компонентов

| Компонент | Путь |
|---|---|
| Репозиторий | /opt/oddshop |
| Production environment | /opt/oddshop/.env.production |
| Эксплуатационные скрипты | /opt/oddshop-ops |
| Состояние релизов | /opt/oddshop/.deploy-state |
| Резервные копии | /opt/oddshop/backups |
| Staging | /home/oddshop/oddshop-staging |

Docker Compose project: oddshop-production.

## 2. CI/CD

CI проверяет frontend, backend, эксплуатационные
скрипты и сборку контейнеров.

После успешного push в feature/production-deployment
публикуются три Docker-образа в GHCR:
backend, migration, frontend.

Образы маркируются полным SHA коммита.

### Выпуск релиза

1. Убедиться, что CI успешно завершился.
2. Открыть GitHub Actions.
3. Выбрать ODD Shop Production Deploy.
4. Нажать Run workflow.
5. Выбрать feature/production-deployment.
6. Указать полный SHA релиза.
7. Дождаться результата.
8. Проверить состояние production.

Workflow проверяет CI, подключается к VPS по SSH
и запускает deploy.sh через systemd.

Деплой автоматически выполняет:

- Скачивание Docker-образов.
- Проверку существующей базы данных.
- Остановку приложения.
- Резервное копирование PostgreSQL.
- Применение миграций.
- Запуск новой версии.
- Проверку контейнеров и HTTPS.
- Обновление состояния релизов.

Во время обновления возможна краткая недоступность.
Параллельные деплои запрещены.
Изменения Compose требуют отдельной проверки.

Push в main не обновляет production автоматически.
После объединения веток необходимо согласовать
правила CI/CD для постоянной релизной ветки.

### Секреты GitHub

Environment: production.

- PRODUCTION_HOST
- PRODUCTION_USER
- PRODUCTION_SSH_KEY
- PRODUCTION_KNOWN_HOSTS

Значения секретов запрещено хранить в Git.
CD-ключ обладает административными возможностями.
SSH restrict не ограничивает выполнение команд.
Доступ к workflow и секретам должен быть доверенным.

## 3. Диагностика

На рабочем компьютере:

    & "$env:LOCALAPPDATA\ODDShop\Tools\oddshop-status.ps1"

На VPS:

    cd /opt/oddshop
    cat .deploy-state/current-release
    cat .deploy-state/previous-release
    ls -la .deploy-state/
    docker ps
    curl -fsS https://oddshop.ru/api/health
    systemctl list-timers --all 'oddshop-*'
    sudo journalctl -u oddshop-monitor.service -n 50 --no-pager

Нормальное состояние:

- HTTP 200 и JSON status=ok.
- Все три production-контейнера healthy.
- pending-release отсутствует.
- deploy-origin и rollback-origin отсутствуют.
- Мониторинг не сообщает предупреждений.

Для завершившихся oneshot-служб состояние inactive
при Result=success является нормальным.

Логи деплоя:

    sudo journalctl -u UNIT_NAME --no-pager

UNIT_NAME берётся из логов GitHub Actions.

Проверять Result, ExecMainStatus и current-release,
а не только цвет GitHub Actions.

## 4. Резервное копирование

Ежедневный backup запускается в 03:00 UTC.

Локальные ежедневные копии хранятся 14 дней.
Формат PostgreSQL custom dump.
Проверяется читаемость архива и SHA-256.

Перед каждым обновлением создаётся отдельный backup.
Автоматическая очистка предрелизных копий не настроена.

После успешного ежедневного backup:

1. Архив шифруется публичным ключом age.
2. Загружается через rclone в приватное S3 Beget.
3. Скачивается обратно для проверки.
4. Сравнивается с отправленным архивом.
5. Записывается маркер успешной проверки.

Маркер:

    /opt/oddshop/.deploy-state/offsite-backup-success

Конфигурация S3:

    ~/.config/oddshop-backup/

Срок хранения S3-копий: 30 дней.

Приватный ключ age отсутствует на VPS.
На компьютере ответственного за инфраструктуру
хранятся DPAPI-защищённый ключ и переносимый
зашифрованный recovery-файл:

    %LOCALAPPDATA%\ODDShop\Recovery

Пароль восстановления хранится отдельно.
Независимая копия recovery-файла вне компьютера
пока не подтверждена.

S3 находится у того же провайдера.
Копии не являются неизменяемыми.

## 5. Восстановление базы данных

Не восстанавливать архив поверх production вслепую.

1. Определить причину сбоя.
2. При необходимости остановить изменение данных.
3. Сохранить текущее состояние базы.
4. Выбрать архив и проверить контрольную сумму.
5. Для S3 скачать и расшифровать архив
   на доверенном компьютере.
6. Восстановить в отдельную PostgreSQL 16.
7. Проверить таблицы, миграции и данные.
8. Проверить приложение с восстановленной базой.
9. Согласовать переключение production.

Пример для подготовленной изолированной базы:

    pg_restore --exit-on-error --no-owner --no-privileges -d oddshop_restore backup.dump

Проверено восстановление локальной копии
и зашифрованной копии из S3.

S3-тест выполнялся на пустой production-базе.
Полное восстановление при потере VPS не проверено.
Фактическое время аварийного восстановления
не измерялось.

Целевой интервал ежедневного резервирования:
24 часа, без гарантии отсутствия потерь данных.

Автоматического восстановления production-БД нет.

## 6. Rollback и recovery

При сбое сначала проверить логи, контейнеры
и состояние релизов.

Не удалять вручную:

- pending-release
- deploy-origin
- rollback-origin

Откат завершённого релиза после согласования:

    cd /opt/oddshop
    bash /opt/oddshop-ops/rollback.sh

Восстановление после незавершённой операции:

    cd /opt/oddshop
    bash /opt/oddshop-ops/recover.sh

Скрипты используют общую блокировку и проверяют
совместимость миграций.

При несовместимых миграциях остановиться
и разбирать ситуацию отдельно.

Rollback приложения не откатывает содержимое БД.

Откат Docker-образов проверен на staging.
Реальный production rollback не выполнялся.
Сценарии эксплуатации покрыты 28 mock-тестами.

## 7. Мониторинг

oddshop-monitor.timer: каждые 5 минут.

Проверяет:

- CPU, RAM, диск.
- Состояние контейнеров.
- Свежесть локального backup.
- Публичный HTTPS API.
- Доступность frontend.
- WWW redirect.

oddshop-offsite-monitor.timer: примерно раз в час.

Проверяет свежесть S3-маркера, наличие объекта
и результаты служб резервного копирования.

S3-монитор не расшифровывает архив повторно.
Внешние аварийные уведомления пока не подключены.

Просмотр таймеров:

    systemctl list-timers --all 'oddshop-*'

Просмотр логов:

    sudo journalctl -u oddshop-monitor.service -n 50 --no-pager
    sudo journalctl -u oddshop-offsite-monitor.service -n 50 --no-pager

Эксплуатационные скрипты установлены независимо
от checkout приложения.

Версия установленных скриптов:

    cat /opt/oddshop-ops/RELEASE_SHA

Обычный деплой не обновляет эксплуатационные
скрипты и systemd units.
Их обновление выполняется отдельно с проверкой
исходников и сохранением предыдущей версии.

## 8. Staging и каталог

Staging имеет отдельные контейнеры, БД,
тома и конфигурацию.

Доступ через SSH-туннель из PowerShell:

    ssh -N -T -o ExitOnForwardFailure=yes -o IdentitiesOnly=yes -o BatchMode=yes -o StrictHostKeyChecking=yes -i "$env:USERPROFILE\.ssh\oddshop_production" -L 127.0.0.1:18080:127.0.0.1:18080 oddshop@159.194.235.192

Адрес staging:

    http://127.0.0.1:18080/

После объединения frontend и backend проверить:

- Каталог и карточки товаров.
- Корзину.
- Telegram checkout.
- Подтверждение и отмену заказа.
- Резервирование и возврат остатков.

Git переносит код и файлы репозитория,
но не содержимое PostgreSQL.

Актуальные товары, фотографии, размеры,
цены и остатки переносить из существующего
источника данных.

Повторно создавать карточки вручную не требуется,
если исходные данные сохранены.

Не переносить тестовые заказы в production.
Не запускать тестовый seed на боевой БД вслепую.

## 9. Зафиксированное состояние

Дата проверки: 17.12.2026, 15:07 UTC.

- Production release: 68a64d4.
- Previous release: df0f047.
- Pending release: отсутствует.
- Контейнеры: 3 из 3 healthy.
- HTTPS: HTTP 200.
- TLS verification: успешно.
- Ответ API: около 38 мс.
- CPU: 8%.
- RAM: 21%.
- Диск: 25%.
- Предупреждения мониторинга: 0.
- Локальный и S3 backup: успешно.

Первый production-деплой через GitHub Actions
выполнен за 41 секунду по серверным логам.

После успешного обновления GitHub продолжал ждать
из-за RemainAfterExit=yes.
Завершившийся unit остановлен вручную.

Исправление опубликовано:

- feature/production-deployment: fc12b82.
- main: a17e2c4.

Повторный запуск исправленного CD и результат
нового CI пока не подтверждены.
Специальный повторный production-деплой
ради проверки не запланирован.

Инфраструктура готова к дальнейшей интеграции.
Актуальный каталог и проверка объединённого
приложения остаются этапом перед запуском продаж.

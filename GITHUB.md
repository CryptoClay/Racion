# Первый коммит

Создайте на GitHub пустой репозиторий. Для домашнего проекта подойдёт Private. Оставьте выключенными создание README, лицензии и .gitignore.

Если папка уже подключена к GitHub, распакуйте в неё содержимое ZIP. Рядом с папкой .git должны лежать compose.yaml, README.md, .gitignore и каталог client. Сохраните существующую .git. Откройте PowerShell в этой папке.

Если папка ещё не подключена, можно сначала клонировать пустой репозиторий. Замените USER и REPO своими значениями, затем распакуйте архив в созданную папку.

```powershell
git clone https://github.com/USER/REPO.git
cd REPO
```

## Отправка

```powershell
git remote -v
git add .
git status --short
git ls-files .env .env.example catalog/recipes.sqlite
```

Проверьте адрес origin и список файлов. Последняя команда должна показать только .env.example и catalog/recipes.sqlite. Если видите личные данные, остановитесь до коммита.

```powershell
git commit -m "Initial commit: Ration 2.0"
git branch -M main
git push -u origin main
```

В GitHub Desktop выберите подключённый репозиторий, проверьте Changes, заполните Summary, нажмите Commit to main и затем Publish branch или Push origin.

Если в удалённом репозитории уже есть коммиты, клонируйте его в новую папку и распакуйте файлы поверх рабочей копии. Сохраните нужные изменения в README и .gitignore. Отправьте изменения в текущую ветку через git push без принудительной перезаписи истории.

## Обновление существующего сервера

Сделайте резервную копию данных и сохраните .env. В прежней папке проекта обновите исходники и выполните `sh setup.sh`. Сохраните прежнее имя проекта Compose, чтобы подключить прежние тома. При смене папки задайте COMPOSE_PROJECT_NAME по имени из docker compose ls. Не удаляйте тома. Для первой установки см. [README.md](README.md).

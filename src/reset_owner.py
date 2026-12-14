"""Interactive owner recovery from the app container."""
from getpass import getpass
from storage import tx
from src.accounts import encoded

if __name__ == "__main__":
    first=getpass("Новый пароль family (12–256 символов): ")
    if not 12<=len(first)<=256 or first!=getpass("Повторите пароль: "):
        raise SystemExit("Пароль слишком короткий, длинный или не совпал")
    with tx(True) as q:
        if not q("UPDATE accounts SET secret=? WHERE name='family'",encoded(first)).rowcount:
            raise SystemExit("Запустите приложение перед восстановлением")
        q("DELETE FROM logins WHERE name='family'")
        q("DELETE FROM attempts WHERE name='family'")
    print("Пароль изменён, завершены все сеансы family.")

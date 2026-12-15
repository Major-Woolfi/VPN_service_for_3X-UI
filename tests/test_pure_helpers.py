def test_to_int() -> None:
    from main import ScalarUtils

    assert ScalarUtils.to_int("42") == 42
    assert ScalarUtils.to_int(4.9) == 4
    assert ScalarUtils.to_int(None, 7) == 7
    assert ScalarUtils.to_int("not-a-number", 3) == 3
    assert ScalarUtils.to_int(True) == 1


def test_to_float() -> None:
    from main import ScalarUtils

    assert ScalarUtils.to_float("1.5") == 1.5
    assert ScalarUtils.to_float("bad", 2.5) == 2.5
    assert ScalarUtils.to_float(None) == 0.0


def test_str_to_bool() -> None:
    from main import ScalarUtils

    for value in ("1", "true", "YES", "y", "on", " True "):
        assert ScalarUtils.str_to_bool(value) is True
    for value in ("0", "false", "no", "off", ""):
        assert ScalarUtils.str_to_bool(value) is False


def test_bot_token_format() -> None:
    from main import ScalarUtils

    assert ScalarUtils.is_valid_bot_token_format("123456789:AAHtest_token-123")
    assert not ScalarUtils.is_valid_bot_token_format("123456789")
    assert not ScalarUtils.is_valid_bot_token_format("abc:def")
    assert not ScalarUtils.is_valid_bot_token_format("")


def test_sub_id_helpers() -> None:
    from main import IdentityUtils

    assert IdentityUtils.normalize_sub_id("  abc-def_123 ") == "abc-def_123"
    assert (
        IdentityUtils.normalize_sub_id("https://sub.example.com/abc-def_123/?x=1")
        == "abc-def_123"
    )
    assert IdentityUtils.normalize_sub_id("") == ""
    assert IdentityUtils.normalize_sub_id("a?b") == ""
    assert IdentityUtils.mask_sub_id("abcdefgh") == "abc...fgh"
    assert IdentityUtils.mask_sub_id("abc") == "***"


def test_password_hashing() -> None:
    from main import PasswordUtils

    hashed = PasswordUtils.hash("secret-password")
    assert hashed != "secret-password"
    assert PasswordUtils.verify("secret-password", hashed)
    assert not PasswordUtils.verify("wrong-password", hashed)
    assert not PasswordUtils.verify("secret-password", None)


def test_identity_helpers() -> None:
    from main import IdentityUtils

    identity = IdentityUtils.resolve_identity("15", "20")
    assert identity.user_id == 15
    assert identity.telegram_id == 20
    assert (
        IdentityUtils.format_identity(identity)
        == "UID: <code>15</code> (TID: <code>20</code>)"
    )


def test_api_code() -> None:
    from main import ApiUtils

    assert ApiUtils.api_code("ok") == {"code": "ok"}
    assert ApiUtils.api_code("bad", field="x") == {
        "code": "bad",
        "params": {"field": "x"},
    }


def test_translate_falls_back_to_key() -> None:
    from main import LanguageUtils

    assert (
        LanguageUtils.translate("ru", "definitely.missing.key")
        == "definitely.missing.key"
    )


def test_translate_known_key() -> None:
    from main import LanguageUtils

    value = LanguageUtils.translate("ru", "texts.admin_only")
    assert isinstance(value, str)
    assert value != "texts.admin_only"

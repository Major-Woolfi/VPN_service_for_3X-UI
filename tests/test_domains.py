DOMAIN_CLASSES = (
    "Constants",
    "PasswordUtils",
    "AuthTokenUtils",
    "SessionCookieUtils",
    "AuthGuardUtils",
    "TextUtils",
    "ScalarUtils",
    "IdentityUtils",
    "ApiUtils",
    "CodegenUtils",
    "ValidationUtils",
    "EnvUtils",
    "LanguageUtils",
    "FormatUtils",
    "ServerUtils",
    "MessagingUtils",
    "LoggingUtils",
    "PanelUtils",
    "TariffUtils",
    "AdminHelpers",
    "SecretUtils",
    "ExpiryUtils",
    "RefUtils",
    "SortUtils",
    "AuthStateStore",
    "KeyboardUtils",
    "CommandHandlers",
    "ProcessHandlers",
    "BotHandlers",
    "CsvHandlers",
    "NormalizationUtils",
    "StartFlowHandlers",
    "CoOwnerHandlers",
    "ApiHelpers",
    "DebugHandlers",
    "PlategaHandlers",
    "ProfileHandlers",
    "HandlerUtils",
    "ApiAuthHelpers",
    "ApiHandlers",
    "WebSocketHandlers",
    "MiddlewareHandlers",
    "BotServiceHelpers",
    "PartnerFlowHelpers",
    "MaintenanceUtils",
    "ApiRuntimeHelpers",
    "AppLifecycle",
    "PanelClientUtils",
    "RuntimeUtils",
    "RepairUtils",
)

CANONICAL_METHODS = {
    "ApiRuntimeHelpers": ("build_pending_payment_text", "build_pending_payment_keyboard"),
    "CsvHandlers": ("_csv_cell_from_row", "_csv_cell_value"),
    "BotServiceHelpers": ("_custom_confirm_tariff_data",),
    "MaintenanceUtils": ("_load_full_users", "debug_main_keyboard"),
    "MiddlewareHandlers": ("api_rate_limit_middleware", "api_success_code_middleware"),
    "PartnerFlowHelpers": ("_deactivate_partner", "resolve_display_ref_code"),
}

MOVED_MODULE_FUNCTIONS = (
    "_load_full_users",
    "_deactivate_partner",
    "api_rate_limit_middleware",
    "_csv_cell_value",
    "_custom_confirm_tariff_data",
)


def test_domain_classes_present(app: object) -> None:
    missing = [name for name in DOMAIN_CLASSES if not hasattr(app, name)]
    if missing:
        raise AssertionError(f"missing domain classes: {missing}")


def test_canonical_methods_present(app: object) -> None:
    missing = []
    for class_name, methods in CANONICAL_METHODS.items():
        owner = getattr(app, class_name)
        for method in methods:
            if not callable(getattr(owner, method, None)):
                missing.append(f"{class_name}.{method}")
    if missing:
        raise AssertionError(f"missing canonical methods: {missing}")


def test_no_module_aliases_for_moved_functions(app: object) -> None:
    aliases = [name for name in MOVED_MODULE_FUNCTIONS if hasattr(app, name)]
    if aliases:
        raise AssertionError(f"unexpected module-level functions: {aliases}")


def test_constants_runtime_attributes(app: object) -> None:
    constants = app.Constants
    if not isinstance(constants.ADMIN_USER_ID_SET, set):
        raise AssertionError("ADMIN_USER_ID_SET must be a set")
    if not isinstance(constants._CO_OWNER_ACTION_HANDLERS, dict):
        raise AssertionError("_CO_OWNER_ACTION_HANDLERS must be a dict")

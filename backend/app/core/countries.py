# Catálogo fijo de países (~50 más comunes) para "¿En qué países funciona
# Kubiox?" — el admin elige cuáles están habilitados (BillingSettings.
# available_countries, guarda solo los códigos ISO 3166-1 alpha-2). La
# bandera no se guarda: se arma en el frontend a partir del código (trucode
# de emoji de banderas — 2 indicadores regionales), así que acá solo va
# code/name/region.
COUNTRIES = [
    # Sudamérica
    {"code": "PY", "name": "Paraguay", "region": "Sudamérica"},
    {"code": "AR", "name": "Argentina", "region": "Sudamérica"},
    {"code": "BR", "name": "Brasil", "region": "Sudamérica"},
    {"code": "UY", "name": "Uruguay", "region": "Sudamérica"},
    {"code": "CL", "name": "Chile", "region": "Sudamérica"},
    {"code": "BO", "name": "Bolivia", "region": "Sudamérica"},
    {"code": "PE", "name": "Perú", "region": "Sudamérica"},
    {"code": "EC", "name": "Ecuador", "region": "Sudamérica"},
    {"code": "CO", "name": "Colombia", "region": "Sudamérica"},
    {"code": "VE", "name": "Venezuela", "region": "Sudamérica"},
    {"code": "GY", "name": "Guyana", "region": "Sudamérica"},
    {"code": "SR", "name": "Surinam", "region": "Sudamérica"},
    # Centroamérica
    {"code": "GT", "name": "Guatemala", "region": "Centroamérica"},
    {"code": "BZ", "name": "Belice", "region": "Centroamérica"},
    {"code": "HN", "name": "Honduras", "region": "Centroamérica"},
    {"code": "SV", "name": "El Salvador", "region": "Centroamérica"},
    {"code": "NI", "name": "Nicaragua", "region": "Centroamérica"},
    {"code": "CR", "name": "Costa Rica", "region": "Centroamérica"},
    {"code": "PA", "name": "Panamá", "region": "Centroamérica"},
    # Caribe
    {"code": "CU", "name": "Cuba", "region": "Caribe"},
    {"code": "DO", "name": "República Dominicana", "region": "Caribe"},
    {"code": "PR", "name": "Puerto Rico", "region": "Caribe"},
    {"code": "JM", "name": "Jamaica", "region": "Caribe"},
    # Norteamérica
    {"code": "MX", "name": "México", "region": "Norteamérica"},
    {"code": "US", "name": "Estados Unidos", "region": "Norteamérica"},
    {"code": "CA", "name": "Canadá", "region": "Norteamérica"},
    # Europa
    {"code": "ES", "name": "España", "region": "Europa"},
    {"code": "FR", "name": "Francia", "region": "Europa"},
    {"code": "DE", "name": "Alemania", "region": "Europa"},
    {"code": "IT", "name": "Italia", "region": "Europa"},
    {"code": "GB", "name": "Reino Unido", "region": "Europa"},
    {"code": "PT", "name": "Portugal", "region": "Europa"},
    {"code": "NL", "name": "Países Bajos", "region": "Europa"},
    {"code": "BE", "name": "Bélgica", "region": "Europa"},
    {"code": "CH", "name": "Suiza", "region": "Europa"},
    {"code": "AT", "name": "Austria", "region": "Europa"},
    {"code": "SE", "name": "Suecia", "region": "Europa"},
    {"code": "NO", "name": "Noruega", "region": "Europa"},
    {"code": "DK", "name": "Dinamarca", "region": "Europa"},
    {"code": "FI", "name": "Finlandia", "region": "Europa"},
    {"code": "IE", "name": "Irlanda", "region": "Europa"},
    {"code": "PL", "name": "Polonia", "region": "Europa"},
    {"code": "GR", "name": "Grecia", "region": "Europa"},
    {"code": "CZ", "name": "República Checa", "region": "Europa"},
    {"code": "RO", "name": "Rumania", "region": "Europa"},
    {"code": "HU", "name": "Hungría", "region": "Europa"},
    # Oceanía
    {"code": "AU", "name": "Australia", "region": "Oceanía"},
    {"code": "NZ", "name": "Nueva Zelanda", "region": "Oceanía"},
    # Asia
    {"code": "JP", "name": "Japón", "region": "Asia"},
    {"code": "KR", "name": "Corea del Sur", "region": "Asia"},
    {"code": "CN", "name": "China", "region": "Asia"},
    {"code": "TW", "name": "Taiwán", "region": "Asia"},
]

COUNTRIES_BY_CODE = {c["code"]: c for c in COUNTRIES}
VALID_COUNTRY_CODES = set(COUNTRIES_BY_CODE)

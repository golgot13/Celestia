//! Échappement JSON partagé par les sérialiseurs manuels du noyau.
//!
//! Les rapports du noyau construisent leur JSON par concaténation de chaînes
//! plutôt que via `serde_json`. Toute valeur texte d'origine dynamique (nom de
//! cible, filtre, message de log, chemin de fichier...) doit passer par
//! [`escape_json_string`] avant d'être insérée entre guillemets, afin d'éviter
//! qu'un guillemet, un antislash ou un caractère de contrôle ne corrompe (ou,
//! selon le consommateur, n'injecte) la structure JSON produite.

/// Échappe une chaîne pour une insertion sûre entre guillemets JSON.
///
/// Couvre les échappements requis par la RFC 8259 : `"`, `\`, les caractères
/// de contrôle ASCII (`\n`, `\r`, `\t`, `\u0008`, `\u000C`) et les autres
/// caractères de contrôle via `\u00XX`.
pub fn escape_json_string(input: &str) -> String {
    let mut escaped = String::with_capacity(input.len() + 2);
    for ch in input.chars() {
        match ch {
            '"' => escaped.push_str("\\\""),
            '\\' => escaped.push_str("\\\\"),
            '\n' => escaped.push_str("\\n"),
            '\r' => escaped.push_str("\\r"),
            '\t' => escaped.push_str("\\t"),
            '\u{08}' => escaped.push_str("\\b"),
            '\u{0C}' => escaped.push_str("\\f"),
            c if (c as u32) < 0x20 => {
                escaped.push_str(&format!("\\u{:04x}", c as u32));
            }
            c => escaped.push(c),
        }
    }
    escaped
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn leaves_plain_ascii_untouched() {
        assert_eq!(escape_json_string("M31"), "M31");
    }

    #[test]
    fn escapes_quotes_and_backslashes() {
        assert_eq!(
            escape_json_string("Good (1.5-2.5\")"),
            "Good (1.5-2.5\\\")"
        );
        assert_eq!(escape_json_string("a\\b"), "a\\\\b");
    }

    #[test]
    fn escapes_control_characters() {
        assert_eq!(escape_json_string("line1\nline2"), "line1\\nline2");
        assert_eq!(escape_json_string("a\tb"), "a\\tb");
        assert_eq!(escape_json_string("a\u{0001}b"), "a\\u0001b");
    }

    #[test]
    fn produces_structurally_valid_json_when_embedded() {
        let malicious = "\", \"injected\": true, \"x\": \"";
        let json = format!("{{\"name\": \"{}\"}}", escape_json_string(malicious));
        // La valeur échappée ne doit contenir aucun guillemet non échappé.
        let inner = &json[9..json.len() - 2];
        assert!(!inner.contains("\": \""));
    }
}

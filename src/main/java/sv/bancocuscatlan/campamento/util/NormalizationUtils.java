package sv.bancocuscatlan.campamento.util;

import java.text.Normalizer;
import java.util.Locale;

public final class NormalizationUtils {

    private NormalizationUtils() {
    }

    public static String normalizeText(String value) {
        if (value == null) {
            return null;
        }
        String normalized = Normalizer.normalize(value, Normalizer.Form.NFD)
                .replaceAll("\\p{M}", "")
                .toLowerCase(Locale.ROOT)
                .trim()
                .replaceAll("\\s+", " ");
        return normalized.isBlank() ? null : normalized;
    }

    public static String normalizePhone(String value) {
        if (value == null) {
            return null;
        }
        String digits = value.replaceAll("[^0-9]", "");
        return digits.isBlank() ? null : digits;
    }

    public static boolean hasText(String value) {
        return value != null && !value.trim().isEmpty();
    }
}


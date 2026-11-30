package com.servicehub.security;

/**
 * Política centralizada de contraseñas: mínimo 8 caracteres, al menos una letra y un número.
 */
public final class PasswordPolicy {

    private static final int MIN_LENGTH = 8;

    private PasswordPolicy() {
    }

    public static void validate(String password) {
        if (password == null || password.length() < MIN_LENGTH) {
            throw new IllegalArgumentException(
                    "La contraseña debe tener al menos 8 caracteres, incluyendo al menos una letra y un número.");
        }
        boolean hasLetter = false;
        boolean hasDigit = false;
        for (int i = 0; i < password.length(); i++) {
            char c = password.charAt(i);
            if (Character.isLetter(c)) hasLetter = true;
            if (Character.isDigit(c)) hasDigit = true;
        }
        if (!hasLetter || !hasDigit) {
            throw new IllegalArgumentException(
                    "La contraseña debe tener al menos 8 caracteres, incluyendo al menos una letra y un número.");
        }
    }
}

package com.atharva.backend.Exception;

import org.springframework.http.HttpStatus;

/**
 * Thrown when a specific request field fails validation (e.g. an email or
 * username that is already taken, or bad login credentials). Carries the
 * offending field name so the client can show the error inline next to it.
 */
public class FieldValidationException extends RuntimeException {

    private final String field;
    private final HttpStatus status;

    public FieldValidationException(String field, String message, HttpStatus status) {
        super(message);
        this.field = field;
        this.status = status;
    }

    public String getField() {
        return field;
    }

    public HttpStatus getStatus() {
        return status;
    }
}

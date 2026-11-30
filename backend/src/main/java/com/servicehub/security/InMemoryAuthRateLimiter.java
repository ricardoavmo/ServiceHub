package com.servicehub.security;

import org.springframework.stereotype.Service;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayDeque;
import java.util.Deque;
import java.util.concurrent.ConcurrentHashMap;

/**
 * Implementación en memoria con ventana deslizante para AuthRateLimiter.
 * Soporta inyección de Clock para pruebas deterministas sin esperas reales.
 */
@Service
public class InMemoryAuthRateLimiter implements AuthRateLimiter {

    private final ConcurrentHashMap<String, Deque<Instant>> buckets = new ConcurrentHashMap<>();
    private Clock clock;

    public InMemoryAuthRateLimiter() {
        this.clock = Clock.systemUTC();
    }

    public InMemoryAuthRateLimiter(Clock clock) {
        this.clock = clock;
    }

    public void setClock(Clock clock) {
        this.clock = clock != null ? clock : Clock.systemUTC();
    }

    public void clearAll() {
        buckets.clear();
    }

    @Override
    public Decision check(String scope, String key, int maxAttempts, Duration window) {
        String compositeKey = scope + ":" + key;
        Deque<Instant> timestamps = buckets.get(compositeKey);
        if (timestamps == null) {
            return new Decision(true, 0);
        }
        Instant now = clock.instant();
        synchronized (timestamps) {
            evictExpired(timestamps, now, window);
            if (timestamps.size() >= maxAttempts) {
                Instant oldest = timestamps.peekFirst();
                long retryAfter = oldest != null
                        ? Math.max(1L, Duration.between(now, oldest.plus(window)).toSeconds() + 1L)
                        : window.toSeconds();
                return new Decision(false, retryAfter);
            }
            return new Decision(true, 0);
        }
    }

    @Override
    public Decision recordAttempt(String scope, String key, int maxAttempts, Duration window) {
        String compositeKey = scope + ":" + key;
        Deque<Instant> timestamps = buckets.computeIfAbsent(compositeKey, k -> new ArrayDeque<>());
        Instant now = clock.instant();
        synchronized (timestamps) {
            evictExpired(timestamps, now, window);
            if (timestamps.size() >= maxAttempts) {
                Instant oldest = timestamps.peekFirst();
                long retryAfter = oldest != null
                        ? Math.max(1L, Duration.between(now, oldest.plus(window)).toSeconds() + 1L)
                        : window.toSeconds();
                return new Decision(false, retryAfter);
            }
            timestamps.addLast(now);
            return new Decision(true, 0);
        }
    }

    @Override
    public void reset(String scope, String key) {
        buckets.remove(scope + ":" + key);
    }

    private void evictExpired(Deque<Instant> timestamps, Instant now, Duration window) {
        Instant cutoff = now.minus(window);
        while (!timestamps.isEmpty() && !timestamps.peekFirst().isAfter(cutoff)) {
            timestamps.pollFirst();
        }
    }
}

package com.example.examdrill.auth;

import com.example.examdrill.common.ApiException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpSession;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.util.Base64;
import org.springframework.stereotype.Component;

/**
 * 基于 HttpSession 的登录态与 CSRF 校验。
 */
@Component
public class SessionService {

    public static final String USER_ATTRIBUTE = "currentUser";
    private static final String USER_ID = "userId";
    private static final String CSRF_TOKEN = "csrfToken";
    private static final SecureRandom RANDOM = new SecureRandom();

    private final UserRepository users;

    public SessionService(UserRepository users) {
        this.users = users;
    }

    public Long sessionUserId(HttpServletRequest request) {
        HttpSession session = request.getSession(false);
        if (session == null) {
            return null;
        }
        Object value = session.getAttribute(USER_ID);
        return value instanceof Long id ? id : null;
    }

    public SessionUser resolve(HttpServletRequest request) {
        Long id = sessionUserId(request);
        return id == null ? null : users.findById(id);
    }

    public SessionUser current(HttpServletRequest request) {
        return (SessionUser) request.getAttribute(USER_ATTRIBUTE);
    }

    public SessionUser require(HttpServletRequest request) {
        SessionUser user = current(request);
        if (user == null) {
            throw new ApiException("请先登录", 401);
        }
        return user;
    }

    public SessionUser requireAdmin(HttpServletRequest request) {
        SessionUser user = require(request);
        if (!user.isAdmin()) {
            throw new ApiException("仅管理员可以执行此操作", 403);
        }
        return user;
    }

    public String ensureCsrfToken(HttpServletRequest request) {
        HttpSession session = request.getSession(true);
        Object token = session.getAttribute(CSRF_TOKEN);
        if (token instanceof String text) {
            return text;
        }
        String created = newToken();
        session.setAttribute(CSRF_TOKEN, created);
        return created;
    }

    public String csrfToken(HttpServletRequest request) {
        HttpSession session = request.getSession(false);
        Object token = session == null ? null : session.getAttribute(CSRF_TOKEN);
        return token instanceof String text ? text : "";
    }

    public void verifyCsrf(HttpServletRequest request) {
        String expected = csrfToken(request);
        String provided = request.getHeader("X-CSRF-Token");
        if (expected.isEmpty() || provided == null
                || !MessageDigest.isEqual(expected.getBytes(StandardCharsets.UTF_8),
                provided.getBytes(StandardCharsets.UTF_8))) {
            throw new ApiException("会话校验失败，请刷新页面后重试", 403);
        }
    }

    /** 登录成功后重建会话，防止会话固定攻击。 */
    public void start(HttpServletRequest request, SessionUser user) {
        HttpSession old = request.getSession(false);
        if (old != null) {
            old.invalidate();
        }
        HttpSession session = request.getSession(true);
        session.setAttribute(USER_ID, user.id());
        session.setAttribute(CSRF_TOKEN, newToken());
    }

    public void clear(HttpServletRequest request) {
        HttpSession session = request.getSession(false);
        if (session != null) {
            session.invalidate();
        }
    }

    private String newToken() {
        byte[] bytes = new byte[32];
        RANDOM.nextBytes(bytes);
        return Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
    }
}

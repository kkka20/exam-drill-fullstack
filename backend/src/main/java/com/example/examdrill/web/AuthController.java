package com.example.examdrill.web;

import com.example.examdrill.auth.AuthService;
import com.example.examdrill.auth.SessionService;
import com.example.examdrill.auth.SessionUser;
import com.example.examdrill.common.Req;
import com.example.examdrill.common.Responses;
import jakarta.servlet.http.HttpServletRequest;
import java.util.LinkedHashMap;
import java.util.Map;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api")
public class AuthController {

    private final AuthService auth;
    private final SessionService sessions;

    public AuthController(AuthService auth, SessionService sessions) {
        this.auth = auth;
        this.sessions = sessions;
    }

    @GetMapping("/session")
    public Map<String, Object> session(HttpServletRequest request) {
        String csrf = sessions.ensureCsrfToken(request);
        SessionUser user = sessions.current(request);
        Map<String, Object> data = new LinkedHashMap<>();
        data.put("csrf_token", csrf);
        data.put("user", user == null ? null : userMap(user));
        return Responses.ok(data);
    }

    @GetMapping("/me")
    public Map<String, Object> me(HttpServletRequest request) {
        SessionUser user = sessions.require(request);
        Map<String, Object> data = userMap(user);
        data.put("csrf_token", sessions.csrfToken(request));
        return Responses.ok(data);
    }

    @PostMapping("/register")
    public Map<String, Object> register(@RequestBody(required = false) Map<String, Object> body) {
        Map<String, Object> data = Req.body(body);
        Object username = data.get("username");
        Object password = data.get("password");
        if (username != null && !(username instanceof String)) {
            throw new com.example.examdrill.common.ApiException("用户名必须为文本");
        }
        auth.register((String) username, password instanceof String text ? text : null);
        return Responses.ok(Map.of("msg", "注册成功，请登录"));
    }

    @PostMapping("/login")
    public Map<String, Object> login(HttpServletRequest request,
                                     @RequestBody(required = false) Map<String, Object> body) {
        Map<String, Object> data = Req.body(body);
        Object username = data.get("username");
        Object password = data.get("password");
        if (username != null && !(username instanceof String)) {
            throw new com.example.examdrill.common.ApiException("用户名必须为文本");
        }
        SessionUser user = auth.login((String) username, password instanceof String text ? text : null);
        sessions.start(request, user);
        Map<String, Object> result = new LinkedHashMap<>();
        result.put("username", user.username());
        result.put("role", user.role());
        result.put("csrf_token", sessions.csrfToken(request));
        return Responses.ok(result);
    }

    @PostMapping("/logout")
    public Map<String, Object> logout(HttpServletRequest request) {
        sessions.require(request);
        sessions.clear(request);
        return Responses.ok();
    }

    private Map<String, Object> userMap(SessionUser user) {
        Map<String, Object> data = new LinkedHashMap<>();
        data.put("id", user.id());
        data.put("username", user.username());
        data.put("role", user.role());
        return data;
    }
}

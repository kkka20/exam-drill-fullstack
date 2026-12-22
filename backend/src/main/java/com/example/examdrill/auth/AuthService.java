package com.example.examdrill.auth;

import com.example.examdrill.common.ApiException;
import java.util.Map;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class AuthService {

    private final UserRepository users;
    private final PasswordEncoder encoder;

    public AuthService(UserRepository users, PasswordEncoder encoder) {
        this.users = users;
        this.encoder = encoder;
    }

    @Transactional
    public void register(String username, String password) {
        String name = username == null ? "" : username.strip();
        if (name.length() < 3 || !name.matches("[\\w\\-\\u3400-\\u9fff]+")) {
            throw new ApiException("用户名需为 3—50 位字母、数字、中文、下划线或短横线");
        }
        if (name.length() > 50) {
            throw new ApiException("用户名需为 3—50 位字母、数字、中文、下划线或短横线");
        }
        if (password == null || password.length() < 6 || password.length() > 128) {
            throw new ApiException("密码长度需为 6—128 位");
        }
        if (users.existsByUsername(name)) {
            throw new ApiException("用户名已存在", 409);
        }
        users.insert(name, encoder.encode(password), "student");
    }

    @Transactional
    public SessionUser login(String username, String password) {
        String name = username == null ? "" : username.strip();
        if (name.isEmpty()) {
            throw new ApiException("用户名或密码错误", 401);
        }
        if (password == null || password.isEmpty() || password.length() > 128) {
            throw new ApiException("请输入有效密码");
        }
        Map<String, Object> row = users.findByUsername(name);
        String stored = row == null ? null : String.valueOf(row.get("password_hash"));
        if (stored == null || !encoder.matches(password, stored)) {
            throw new ApiException("用户名或密码错误", 401);
        }
        long id = ((Number) row.get("id")).longValue();
        return new SessionUser(id, String.valueOf(row.get("username")), String.valueOf(row.get("role")));
    }
}

package com.example.examdrill.auth;

import com.example.examdrill.common.Db;
import java.util.List;
import java.util.Map;
import org.springframework.stereotype.Repository;

@Repository
public class UserRepository {

    private final Db db;

    public UserRepository(Db db) {
        this.db = db;
    }

    public SessionUser findById(long id) {
        Map<String, Object> row = db.first("SELECT id,username,role FROM users WHERE id=?", id);
        return row == null ? null : toUser(row);
    }

    /** 登录时读取完整行，包含 password_hash。 */
    public Map<String, Object> findByUsername(String username) {
        return db.first("SELECT id,username,password_hash,role FROM users WHERE username=?", username);
    }

    public boolean existsByUsername(String username) {
        return db.first("SELECT id FROM users WHERE username=?", username) != null;
    }

    public void insert(String username, String passwordHash, String role) {
        db.update("INSERT INTO users (username,password_hash,role) VALUES (?,?,?)",
                username, passwordHash, role);
    }

    public List<Map<String, Object>> listAll() {
        return db.query("SELECT id,username,role,DATE_FORMAT(created_at,'%Y-%m-%d %H:%i:%s') AS created_at "
                + "FROM users ORDER BY id");
    }

    private SessionUser toUser(Map<String, Object> row) {
        return new SessionUser(((Number) row.get("id")).longValue(),
                String.valueOf(row.get("username")), String.valueOf(row.get("role")));
    }
}

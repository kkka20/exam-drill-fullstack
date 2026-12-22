package com.example.examdrill.auth;

/**
 * 登录用户：会话里只保存编号，每次请求重新读取，避免使用过期角色。
 */
public record SessionUser(long id, String username, String role) {

    public boolean isAdmin() {
        return "admin".equals(role);
    }
}

package com.example.examdrill.web;

import com.example.examdrill.common.Responses;
import java.util.LinkedHashMap;
import java.util.Map;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api")
public class SystemController {

    private final JdbcTemplate jdbc;

    public SystemController(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    @GetMapping("/health")
    public Map<String, Object> health() {
        String database = jdbc.queryForObject("SELECT DATABASE()", String.class);
        Map<String, Object> data = new LinkedHashMap<>();
        data.put("service", "exam-drill-training");
        data.put("database", database);
        return Responses.ok(data);
    }
}

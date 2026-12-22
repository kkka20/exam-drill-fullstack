package com.example.examdrill;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;

/**
 * 刷题宝典 · 数据库实训版（Spring Boot 3 + MySQL 8）。
 */
@SpringBootApplication
public class ExamDrillApplication {

    public static void main(String[] args) {
        SpringApplication.run(ExamDrillApplication.class, args);
        System.out.println("刷题宝典 · 数据库实训版已启动：http://127.0.0.1:8080/login");
    }
}

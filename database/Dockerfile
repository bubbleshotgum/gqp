FROM mysql:8.0

ENV MYSQL_DATABASE=telemedicine \
    MYSQL_USER=telemed \
    MYSQL_PASSWORD=telemed \
    MYSQL_ROOT_PASSWORD=telemed-root \
    LANG=C.UTF-8 \
    LC_ALL=C.UTF-8

COPY my.cnf /etc/mysql/conf.d/my.cnf
COPY init/ /docker-entrypoint-initdb.d/

EXPOSE 3306

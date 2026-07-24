FROM nginx:alpine
COPY dist /usr/share/nginx/html
# Remove o conf padrão e coloca o nosso
RUN rm /etc/nginx/conf.d/default.conf
COPY nginx.conf /etc/nginx/conf.d/

EXPOSE 4001
CMD ["nginx", "-g", "daemon off;"]

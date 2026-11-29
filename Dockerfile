FROM node:20-alpine

WORKDIR /app

COPY package*.json ./
COPY marylin-crm/package*.json ./marylin-crm/

RUN npm install

COPY . .

RUN npm run build

EXPOSE 3000

CMD ["npm", "start"]
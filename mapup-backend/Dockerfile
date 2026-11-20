FROM golang:1.25-alpine AS builder

WORKDIR /app

# Using go.sum* makes it optional so the build won't fail if go.sum doesn't exist yet
COPY go.mod go.sum* ./
RUN go mod download

# Copy the rest of the source code
COPY . .

# Build the binary
RUN CGO_ENABLED=0 GOOS=linux go build -o mapup-backend .

FROM alpine:latest
WORKDIR /root/
COPY --from=builder /app/mapup-backend .

EXPOSE 8080
CMD ["./mapup-backend"]
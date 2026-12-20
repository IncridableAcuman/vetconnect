FROM nginx:alpine

# Apply the Alpine security updates available for the pinned nginx base.
# The proxy image is otherwise the official nginx image.
RUN apk upgrade --no-cache

# Hosting Santa Scramble with nginx

Santa Scramble builds into plain static files (HTML, JavaScript and CSS), so nginx only has to serve them. The web server does not need Node.js or any other server-side software.

## Requirements

- **Node.js** on the machine where you build the game. The web server does not need it.
- **A server running nginx**, plus a domain pointing to it if you want a proper address.
- **Optional:** a free HTTPS certificate from Let's Encrypt (`certbot`).

## 1. Build the game

On your own computer, in the repository folder:

```bash
npm install
npm run build
```

The finished site goes in `dist/`: an `index.html` and an `assets/` folder with the bundled game. To try the build locally before uploading, run `npm run preview`.

## 2. Copy the build to the server

Copy the contents of `dist/` to a folder on the server, for example `/var/www/santa-scramble`:

```bash
rsync -av --delete dist/ user@your-server:/var/www/santa-scramble/
```

`--delete` removes files from older builds that are no longer needed. Replace `user@your-server` with your own login and server address.

## 3. Configure nginx

Create a site configuration, for example `/etc/nginx/sites-available/santa-scramble`:

```nginx
server {
    listen 80;
    server_name your-domain.com;

    root /var/www/santa-scramble;
    index index.html;

    location / {
        try_files $uri $uri/ /index.html;
    }

    # Built files have a hash in their name, so browsers can cache them for a long time
    location /assets/ {
        expires 1y;
        add_header Cache-Control "public, immutable";
    }

    # Always fetch the latest index.html, so players get new versions right away
    location = /index.html {
        add_header Cache-Control "no-cache";
    }

    gzip on;
    gzip_types text/css application/javascript;
}
```

Replace `your-domain.com` with your domain, then enable the site and reload nginx:

```bash
sudo ln -s /etc/nginx/sites-available/santa-scramble /etc/nginx/sites-enabled/
sudo nginx -t && sudo systemctl reload nginx
```

`nginx -t` checks the configuration first, so a mistake will not take the server down.

## 4. Turn on HTTPS (optional)

With `certbot` installed on the server:

```bash
sudo certbot --nginx -d your-domain.com
```

Certbot gets a certificate, updates the nginx configuration and sets up automatic renewal.

## Updating the game

Build again and repeat the copy from step 2:

```bash
npm run build
rsync -av --delete dist/ user@your-server:/var/www/santa-scramble/
```

Because `index.html` is never cached, players get the new version on their next visit. You do not need to reload nginx.

## Good to know

- **Hosting in a subfolder:** If the game lives under a path such as `your-domain.com/santa/` instead of the domain's root, add `base: '/santa/'` to `vite.config.ts` before building, and use that path in the nginx `location`. Otherwise the links to the game's files break.
- **External resources:** The page loads Tailwind CSS (styling for the HUD and screens) from its CDN and the pixel font from Google Fonts at runtime, so visitors' browsers contact those services. The Tailwind CDN version is meant for development and shows a warning in the browser console. To make the build fully self-contained, switch Tailwind to a build-time setup and bundle the font with the game.
- **Performance readout:** Adding `?debug` to the address shows frames per second and draw calls in the corner, on the published site too. It stays hidden without the parameter.

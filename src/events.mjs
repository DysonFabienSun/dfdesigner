export function createEvents(version, disconnect) {
  const clients = new Set();
  return {
    get connected() { return clients.size > 0; },
    connect(response, initialShow) {
      response.writeHead(200, {
        'Content-Type': 'text/event-stream',
        'Cache-Control': 'no-store',
        Connection: 'keep-alive',
      });
      response.write('retry: 500\n\n');
      response.write(message('hello', { version }));
      if (initialShow) response.write(message('show', initialShow));
      clients.add(response);
      const heartbeat = setInterval(() => response.write(': heartbeat\n\n'), 15000);
      response.on('close', () => {
        clearInterval(heartbeat);
        clients.delete(response);
        if (!clients.size) disconnect();
      });
    },
    send(event, data) {
      const body = message(event, data);
      for (const client of clients) client.write(body);
    },
    close() {
      for (const client of clients) client.end();
    },
  };
}

function message(event, data) {
  return `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;
}

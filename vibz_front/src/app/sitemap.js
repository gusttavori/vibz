const getServerApiUrl = () => {
  const apiUrl = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000/api';
  if (apiUrl === '/api') {
    return 'https://vibz.onrender.com/api';
  }
  return apiUrl;
};

const createEventSlug = (title) => {
  if (!title) return '';
  return title
    .toString()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-');
};

const isEventActiveAndPublic = (event, today) => {
  if (!event) return false;
  if (event.status && event.status !== 'approved') return false;
  if (event.isHidden === true || event.hidden === true || event.isVisible === false) return false;

  if (Array.isArray(event.sessions) && event.sessions.length > 0) {
    return event.sessions.some((s) => {
      const raw = s.endDate || s.date;
      if (!raw) return true;
      const d = new Date(raw);
      if (isNaN(d.getTime())) return true;
      d.setHours(23, 59, 59, 999);
      return d >= today;
    });
  }

  if (event.date) {
    const d = new Date(event.date);
    if (!isNaN(d.getTime())) {
      d.setHours(23, 59, 59, 999);
      return d >= today;
    }
  }

  return true;
};

export default async function sitemap() {
  const baseUrl = 'https://vibzeventos.com.br';
  const serverApiUrl = getServerApiUrl();

  // 1. Rotas estáticas principais (apenas páginas públicas)
  const staticRoutes = [
    { path: '', changeFrequency: 'daily', priority: 1.0 },
    { path: '/eventos', changeFrequency: 'hourly', priority: 0.9 },
    { path: '/sobre', changeFrequency: 'monthly', priority: 0.5 },
  ].map((route) => ({
    url: `${baseUrl}${route.path}`,
    lastModified: new Date(),
    changeFrequency: route.changeFrequency,
    priority: route.priority,
  }));

  // 2. Busca os eventos ativos direto da API para mapear as URLs amigáveis
  try {
    const response = await fetch(`${serverApiUrl}/events`, {
      next: { revalidate: 3600 },
    });

    if (response.ok) {
      const events = await response.json();
      const today = new Date();
      today.setHours(0, 0, 0, 0);

      const dynamicRoutes = (Array.isArray(events) ? events : [])
        .filter((event) => isEventActiveAndPublic(event, today))
        .map((event) => {
          const slug =
            event.slug || createEventSlug(event.title) || event.id || event._id;

          return {
            url: `${baseUrl}/evento/${slug}`,
            lastModified: new Date(
              event.updatedAt || event.createdAt || event.date || new Date()
            ),
            changeFrequency: 'weekly',
            priority: 0.8,
          };
        });

      return [...staticRoutes, ...dynamicRoutes];
    }
  } catch (error) {
    console.error('Erro ao gerar rotas dinâmicas para o sitemap:', error);
  }

  return staticRoutes;
}
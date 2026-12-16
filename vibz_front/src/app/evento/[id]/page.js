import EventoClient from './EventoClient';

// URL específica para o Servidor (Node.js precisa do link absoluto, não entende "/api")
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

// ==========================================
// SEO E OPEN GRAPH (WhatsApp / Instagram)
// ==========================================
export async function generateMetadata({ params }) {
    const resolvedParams = await params;
    const idOrSlug = resolvedParams?.id;

    if (!idOrSlug) {
        return { title: 'Evento não encontrado' };
    }

    try {
        const res = await fetch(`${getServerApiUrl()}/events/${encodeURIComponent(idOrSlug)}`, {
            cache: 'no-store'
        });

        if (!res.ok) {
            return { title: 'Evento não encontrado' };
        }

        const evento = await res.json();

        const parsedDate = evento.date ? new Date(evento.date) : null;
        const dataEvento =
            parsedDate && !isNaN(parsedDate.getTime())
                ? ` - ${parsedDate.toLocaleDateString('pt-BR')}`
                : '';

        const descricaoCurta = evento.description
            ? evento.description.substring(0, 150).trim() + (evento.description.length > 150 ? '...' : '')
            : 'Garanta seu ingresso na Vibz!';

        const canonicalSlug = evento.slug || createEventSlug(evento.title) || idOrSlug;
        const canonicalUrl = `https://vibzeventos.com.br/evento/${canonicalSlug}`;
        const ogImage = evento.imageUrl || 'https://vibzeventos.com.br/img/vibe_site.png';

        return {
            title: evento.title,
            description: descricaoCurta,
            alternates: {
                canonical: canonicalUrl,
            },
            openGraph: {
                title: `${evento.title}${dataEvento} | Vibz`,
                description: descricaoCurta,
                url: canonicalUrl,
                siteName: 'Vibz',
                images: [
                    {
                        url: ogImage,
                        width: 1200,
                        height: 630,
                        alt: evento.title,
                    },
                ],
                locale: 'pt_BR',
                type: 'website',
            },
            twitter: {
                card: 'summary_large_image',
                title: `${evento.title} | Vibz`,
                description: descricaoCurta,
                images: [ogImage],
            },
        };
    } catch (error) {
        console.error('Erro ao gerar metadata:', error);
        return {
            title: 'Ingressos Oficiais',
        };
    }
}

// ==========================================
// RENDERIZAÇÃO DA PÁGINA
// ==========================================
export default function EventoPage() {
    return <EventoClient />;
}
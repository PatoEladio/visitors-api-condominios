import { Injectable, Logger, OnApplicationBootstrap, OnModuleDestroy } from '@nestjs/common';
import { VisitorsService } from './visitors.service';

const TIMEZONE = 'America/Santiago';

// Milisegundos que faltan para las próximas 00:00 en Chile (considera el horario de verano)
function msUntilNextMidnightInChile(now = new Date()): number {
  // Hora actual en Chile como "HH:mm:ss"
  const [h, m, s] = now
    .toLocaleTimeString('en-GB', { timeZone: TIMEZONE, hour12: false })
    .split(':')
    .map(Number);
  const elapsed = ((h % 24) * 3600 + m * 60 + s) * 1000 + now.getMilliseconds();
  // +1 s de margen para quedar con seguridad en el día nuevo
  return 24 * 3600 * 1000 - elapsed + 1000;
}

// Cierra todos los días a las 00:00 (hora de Chile) las visitas del día anterior en que la persona
// no llegó. Además se ejecuta al iniciar la API, por si el servidor estaba apagado a medianoche.
// No usa dependencias externas: un setTimeout que se reprograma después de cada ejecución.
@Injectable()
export class VisitorsScheduler implements OnApplicationBootstrap, OnModuleDestroy {
  private readonly logger = new Logger(VisitorsScheduler.name);
  private timer: NodeJS.Timeout | null = null;

  constructor(private readonly visitorsService: VisitorsService) {}

  async onApplicationBootstrap() {
    await this.runClose('inicio de la API');
    this.scheduleNext();
  }

  onModuleDestroy() {
    if (this.timer) clearTimeout(this.timer);
  }

  private scheduleNext() {
    const delay = msUntilNextMidnightInChile();
    this.timer = setTimeout(async () => {
      await this.runClose('00:00');
      this.scheduleNext();
    }, delay);
    this.logger.log(`Próximo cierre de visitas en ${Math.round(delay / 60000)} min`);
  }

  private async runClose(reason: string) {
    try {
      const closed = await this.visitorsService.closeNoShows();
      this.logger.log(`Cierre de visitas (${reason}): ${closed} visita(s) cerrada(s) por no llegar`);
    } catch (err) {
      this.logger.error(`Error al cerrar visitas (${reason})`, err instanceof Error ? err.stack : String(err));
    }
  }
}

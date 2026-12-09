import { inject } from '@angular/core';
import { Routes, Router } from '@angular/router';
import { LoginComponent } from './features/login/login.component';
import { AdminLayoutComponent } from './shared/layouts/admin-layout.component';
import { authGuard, moduloGuard } from './core/guards/auth.guard';
import { AuthService } from './core/services/auth.service';

export const routes: Routes = [
  {
    path: 'login',
    component: LoginComponent
  },
  {
    path: 'sin-acceso',
    canActivate: [authGuard],
    loadComponent: () =>
      import('./features/sin-acceso/sin-acceso.component').then(m => m.SinAccesoComponent)
  },
  {
    path: '',
    component: AdminLayoutComponent,
    canActivate: [authGuard],
    children: [
      {
        path: '',
        loadComponent: () =>
          import('./features/inicio-redirect/inicio-redirect.component')
            .then(m => m.InicioRedirectComponent),
        pathMatch: 'full'
      },

      {
        path: 'unauthorized',
        loadComponent: () =>
          import('./features/unauthorized/unauthorized.component').then(m => m.UnauthorizedComponent)
      },

      {
        path: 'perfil',
        loadComponent: () =>
          import('./features/perfil/perfil.component').then(m => m.PerfilComponent),
        canActivate: [authGuard]
      },

      {
        path: 'notificaciones',
        loadComponent: () =>
          import('./features/notificaciones/notificaciones.component').then(m => m.NotificacionesComponent),
        canActivate: [
          authGuard,
          moduloGuard('notificaciones')
        ]
      },

      {
        path: 'dashboard',
        loadComponent: () =>
          import('./features/dashboard/dashboard.component').then(m => m.DashboardComponent),
        canActivate: [
          authGuard,
          moduloGuard('dashboard')
        ]
      },

      {
        path: 'servicios',
        loadComponent: () =>
          import('./features/servicios/servicios.component').then(m => m.ServiciosComponent),
        canActivate: [
          authGuard,
          moduloGuard('servicios')
        ]
      },

      {
        path: 'aprobaciones',
        loadComponent: () =>
          import('./features/aprobaciones/aprobaciones.component').then(m => m.AprobacionesComponent),
        canActivate: [
          authGuard,
          moduloGuard('aprobaciones')
        ]
      },

      {
        path: 'productividad',
        loadComponent: () =>
          import('./features/productividad/productividad.component').then(m => m.ProductividadComponent),
        canActivate: [
          authGuard,
          moduloGuard('productividad')
        ]
      },

      {
        path: 'mapa-operativo',
        redirectTo: () => inject(Router).parseUrl('/agencias?tab=mapa'),
        pathMatch: 'full'
      },

      {
        path: 'agencias',
        loadComponent: () =>
          import('./features/sucursales/sucursales.component').then(m => m.SucursalesComponent),
        canActivate: [
          authGuard,
          moduloGuard('agencias')
        ]
      },
      {
        path: 'agencias/:id',
        loadComponent: () =>
          import('./features/sucursales/sucursal-detail.component').then(m => m.SucursalDetailComponent),
        canActivate: [
          authGuard,
          moduloGuard('agencias')
        ]
      },
      {
        path: 'sucursales',
        redirectTo: () => {
          const auth = inject(AuthService);
          const router = inject(Router);
          const destino = auth.hasModuleAccess('agencias') ? '/agencias' : auth.rutaInicial();
          return router.parseUrl(destino);
        },
        pathMatch: 'full'
      },
      {
        path: 'sucursales/:id',
        redirectTo: 'agencias/:id'
      },

      {
        path: 'operadores',
        loadComponent: () =>
          import('./features/operadores/operadores.component').then(m => m.OperadoresComponent),
        canActivate: [
          authGuard,
          moduloGuard('operadores')
        ]
      },
      {
        path: 'asignaciones',
        redirectTo: 'operadores'
      },
      {
        path: 'lavadores',
        redirectTo: 'operadores'
      },

      {
        path: 'maquinaria',
        loadComponent: () =>
          import('./features/maquinaria/maquinaria.component').then(m => m.MaquinariaComponent),
        canActivate: [
          authGuard,
          // Matriz de maquinaria: ADMIN, SUPER_ADMIN, COORD_BODEGA, COORD_MANTENIMIENTO, TECNICO, PULIDOR* y LIDER*
          moduloGuard('maquinaria')
        ]
      },

      {
        path: 'taller-tecnico',
        loadComponent: () =>
          import('./features/taller-tecnico/taller-tecnico.component').then(m => m.TallerTecnicoComponent),
        canActivate: [
          authGuard,
          moduloGuard('taller-tecnico')
        ]
      },

      {
        path: 'inventario',
        loadComponent: () =>
          import('./features/inventario/inventario.component').then(m => m.InventarioComponent),
        canActivate: [
          authGuard,
          moduloGuard('inventario')
        ]
      },

      {
        path: 'envios',
        loadComponent: () =>
          import('./features/envios/envios.component').then(m => m.EnviosComponent),
        canActivate: [
          authGuard,
          moduloGuard('envios')
        ]
      },

      // RRHH: tareas del personal y timbradas. Los módulos existen en la base y cada rol los ve según sus permisos.
      {
        path: 'rrhh/tareas',
        loadComponent: () =>
          import('./features/rrhh/rrhh-tareas.component').then(m => m.RrhhTareasComponent),
        canActivate: [
          authGuard,
          moduloGuard('rrhh/tareas')
        ]
      },
      {
        // Abre el detalle de una tarea (los avisos de la campana apuntan aquí).
        path: 'rrhh/tareas/:tarea',
        loadComponent: () =>
          import('./features/rrhh/rrhh-tareas.component').then(m => m.RrhhTareasComponent),
        canActivate: [
          authGuard,
          moduloGuard('rrhh/tareas')
        ]
      },
      {
        path: 'rrhh/timbradas',
        loadComponent: () =>
          import('./features/rrhh/rrhh-timbradas.component').then(m => m.RrhhTimbradasComponent),
        canActivate: [
          authGuard,
          moduloGuard('rrhh/timbradas')
        ]
      },
      {
        path: 'auditoria',
        loadComponent: () =>
          import('./features/auditoria/auditoria.component').then(m => m.AuditoriaComponent),
        canActivate: [
          authGuard,
          moduloGuard('auditoria')
        ]
      },
      {
        path: 'rrhh/solicitudes',
        loadComponent: () =>
          import('./features/rrhh/rrhh-solicitudes.component').then(m => m.RrhhSolicitudesComponent),
        canActivate: [
          authGuard,
          moduloGuard('rrhh/solicitudes')
        ]
      },
      {
        path: 'rrhh/solicitudes/:solicitud',
        loadComponent: () =>
          import('./features/rrhh/rrhh-solicitudes.component').then(m => m.RrhhSolicitudesComponent),
        canActivate: [
          authGuard,
          moduloGuard('rrhh/solicitudes')
        ]
      },
      {
        path: 'rrhh/comunicaciones',
        loadComponent: () =>
          import('./features/rrhh/rrhh-comunicaciones.component').then(m => m.RrhhComunicacionesComponent),
        canActivate: [
          authGuard,
          moduloGuard('rrhh/comunicaciones')
        ]
      },
      {
        path: 'rrhh/dotaciones',
        loadComponent: () =>
          import('./features/rrhh/rrhh-dotaciones.component').then(m => m.RrhhDotacionesComponent),
        canActivate: [
          authGuard,
          moduloGuard('rrhh/dotaciones')
        ]
      },
      {
        path: 'informes-inspeccion',
        loadComponent: () =>
          import('./features/auditorias/informes/informes.component').then(m => m.InformesComponent),
        canActivate: [
          authGuard,
          moduloGuard('informes-inspeccion')
        ]
      },
      {
        path: 'informes-inspeccion/nuevo',
        loadComponent: () =>
          import('./features/auditorias/informes/informe-form.component').then(m => m.InformeFormComponent),
        canActivate: [
          authGuard,
          moduloGuard('informes-inspeccion')
        ]
      },
      {
        path: 'informes-inspeccion/:id/editar',
        loadComponent: () =>
          import('./features/auditorias/informes/informe-form.component').then(m => m.InformeFormComponent),
        canActivate: [
          authGuard,
          moduloGuard('informes-inspeccion')
        ]
      },
      {
        path: 'informes-inspeccion/:id',
        loadComponent: () =>
          import('./features/auditorias/informes/informe-detail.component').then(m => m.InformeDetailComponent),
        canActivate: [
          authGuard,
          moduloGuard('informes-inspeccion')
        ]
      },
      {
        path: 'configuracion-sellos',
        loadComponent: () =>
          import('./features/auditorias/sellos/sellos.component').then(m => m.SellosComponent),
        canActivate: [
          authGuard,
          moduloGuard('configuracion/sellos')
        ]
      },
      {
        path: 'auditorias-5s',
        loadComponent: () =>
          import('./features/auditorias/auditoria5s/auditorias5s.component').then(m => m.Auditorias5sComponent),
        canActivate: [
          authGuard,
          moduloGuard('auditorias-5s')
        ]
      },
      {
        path: 'auditorias-5s/nueva',
        loadComponent: () =>
          import('./features/auditorias/auditoria5s/auditoria5s-form.component').then(m => m.Auditoria5sFormComponent),
        canActivate: [
          authGuard,
          moduloGuard('auditorias-5s')
        ]
      },
      {
        path: 'auditorias-5s/:id/editar',
        loadComponent: () =>
          import('./features/auditorias/auditoria5s/auditoria5s-form.component').then(m => m.Auditoria5sFormComponent),
        canActivate: [
          authGuard,
          moduloGuard('auditorias-5s')
        ]
      },
      {
        path: 'auditorias-5s/:id',
        loadComponent: () =>
          import('./features/auditorias/auditoria5s/auditoria5s-detail.component').then(m => m.Auditoria5sDetailComponent),
        canActivate: [
          authGuard,
          moduloGuard('auditorias-5s')
        ]
      },

      {
        path: 'reportes',
        loadComponent: () =>
          import('./features/reportes/reportes.component').then(m => m.ReportesComponent),
        canActivate: [
          authGuard,
          moduloGuard('reportes')
        ]
      },

      {
        path: 'usuarios',
        loadComponent: () =>
          import('./features/usuarios/usuarios.component').then(m => m.UsuariosComponent),
        canActivate: [
          authGuard,
          moduloGuard('usuarios')
        ]
      },
      {
        path: 'configuracion/servicios',
        loadComponent: () =>
          import('./features/configuracion/catalogo-servicios/catalogo-servicios.component').then(m => m.CatalogoServiciosComponent),
        canActivate: [
          authGuard,
          moduloGuard('configuracion/servicios')
        ]
      },
      {
        path: 'servicios/catalogo',
        redirectTo: 'configuracion/servicios',
        pathMatch: 'full'
      }
    ]
  },
  {
    path: '**',
    redirectTo: 'login'
  }
];

import { Component, PLATFORM_ID, inject, signal, computed, OnInit } from '@angular/core';
import { CommonModule, DatePipe, isPlatformBrowser } from '@angular/common';
import { RouterLink } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { LanguageService } from '../../core/services/language.service';
import { AdminBookingsService } from '../../core/services/admin-bookings.service';
import { VehiclesService } from '../../core/services/vehicles.service';
import { PublicService } from '../../core/services/public.service';
import { BookingRequestItem, Review, ServiceItem, Vehicle } from '../../core/interfaces/api.models';
import { AdminLoadingStateComponent } from '../../shared/components/admin-state/admin-loading-state.component';

interface ChartBarPoint {
  label: string;
  count: number;
  heightPct: number;
  dateStr: string;
}

interface DonutSegment {
  key: string;
  labelKey: string;
  count: number;
  pct: number;
  color: string;
  dashArray: string;
  dashOffset: number;
}

@Component({
  selector: 'app-dashboard',
  standalone: true,
  imports: [CommonModule, DatePipe, RouterLink, TranslocoPipe, AdminLoadingStateComponent],
  template: `
    <div class="page-container" [attr.dir]="langService.dir()">
      <div class="page-header">
        <div style="display:flex;align-items:center;gap:1.25rem;">
          <div style="width:52px;height:52px;border-radius:12px;background:linear-gradient(135deg,rgba(146, 112, 31,0.15),rgba(146, 112, 31,0.05));border:1px solid rgba(146, 112, 31,0.35);display:flex;align-items:center;justify-content:center;color:#92701F;flex-shrink:0;">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" style="width:28px;height:28px;">
              <rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/><rect x="14" y="14" width="7" height="7"/><rect x="3" y="14" width="7" height="7"/>
            </svg>
          </div>
          <div>
          <h1 class="page-title">{{ 'dashboard.title' | transloco }}</h1>
          <p class="page-subtitle">{{ 'dashboard.subtitle' | transloco }}</p>
        </div>
        </div>
        <div class="header-actions">
          <a [routerLink]="['/' + langService.currentLang() + '/bookings']" [queryParams]="{ create: 'true' }" class="btn btn-primary">
            <span>{{ 'dashboard.newBooking' | transloco }}</span>
          </a>
        </div>
      </div>

      @if (loading()) {
        <app-admin-loading-state variant="grid" />
      }

      <!-- KPI Metric Cards with Week-over-Week Trend Arrows -->
      <div class="stats-grid" [class.hidden-during-load]="loading()">
        <div class="stat-card">
          <div class="stat-icon navy">
            <svg class="icon-outline icon-outline-md" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6">
              <path d="M5 17h14M4 11l2.5-6h11L20 11M3 11h18v6H3z"/><circle cx="7" cy="17" r="2"/><circle cx="17" cy="17" r="2"/>
            </svg>
          </div>
          <div class="stat-info">
            <span class="stat-label">{{ 'dashboard.totalVehicles' | transloco }}</span>
            <strong class="stat-value">{{ totalVehiclesCount() }}</strong>
            <span class="stat-trend positive">
              ⬆ {{ activeVehiclesCount() }} {{ 'dashboard.activeVehiclesLabel' | transloco }}
            </span>
          </div>
        </div>

        <div class="stat-card">
          <div class="stat-icon crimson">
            <svg class="icon-outline icon-outline-md" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6">
              <rect x="3" y="4" width="18" height="17" rx="2"/>
              <path d="M8 2v4M16 2v4M3 10h18M8 14h4"/>
            </svg>
          </div>
          <div class="stat-info">
            <span class="stat-label">{{ 'dashboard.activeBookings' | transloco }}</span>
            <strong class="stat-value">{{ activeBookingsCount() }}</strong>
            <span class="stat-trend" [class.positive]="weeklyDelta().diff >= 0" [class.negative]="weeklyDelta().diff < 0">
              <span>{{ weeklyDelta().diff >= 0 ? '⬆' : '⬇' }}</span>
              <span>{{ weeklyDelta().diff >= 0 ? '+' : '' }}{{ weeklyDelta().diff }} {{ 'dashboard.vsLastWeek' | transloco }}</span>
            </span>
          </div>
        </div>

        <div class="stat-card">
          <div class="stat-icon gold">
            <svg class="icon-outline icon-outline-md" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6">
              <rect x="2" y="7" width="20" height="14" rx="2"/>
              <path d="M16 7V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v2"/>
            </svg>
          </div>
          <div class="stat-info">
            <span class="stat-label">{{ 'dashboard.availableServices' | transloco }}</span>
            <strong class="stat-value">{{ availableServicesCount() }}</strong>
            <span class="stat-trend positive">{{ 'dashboard.featuredServices' | transloco }}</span>
          </div>
        </div>

        <div class="stat-card">
          <div class="stat-icon warning">
            <svg class="icon-outline icon-outline-md" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6">
              <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/>
            </svg>
          </div>
          <div class="stat-info">
            <span class="stat-label">{{ 'dashboard.rating' | transloco }}</span>
            <strong class="stat-value">{{ averageRatingDisplay() }}</strong>
            <span class="stat-trend positive">⬆ {{ reviews().length }} {{ 'dashboard.reviewsCountLabel' | transloco }}</span>
          </div>
        </div>
      </div>

      <!-- Analytics Row: Bookings Trend Bar Chart + Status Donut Chart -->
      <div class="analytics-grid" [class.hidden-during-load]="loading()">
        <!-- Bookings Trend Chart (7 / 30 Days) -->
        <div class="card chart-card">
          <div class="card-header">
            <h3>{{ 'dashboard.bookingsChart' | transloco }}</h3>
            <div class="range-pills">
              <button type="button" class="range-pill" [class.active]="chartRange() === 7" (click)="chartRange.set(7)">
                {{ 'dashboard.last7Days' | transloco }}
              </button>
              <button type="button" class="range-pill" [class.active]="chartRange() === 30" (click)="chartRange.set(30)">
                {{ 'dashboard.last30Days' | transloco }}
              </button>
            </div>
          </div>

          <div class="bar-chart-wrap" [class.dense]="chartRange() === 30">
            @for (pt of chartBars(); track pt.dateStr) {
              <div class="bar-col" [title]="pt.dateStr + ': ' + pt.count">
                <div class="bar-track">
                  <div class="bar-fill" [style.height.%]="pt.heightPct">
                    @if (pt.count > 0 && chartRange() === 7) {
                      <span class="bar-val">{{ pt.count }}</span>
                    }
                  </div>
                </div>
                <span class="bar-lbl">{{ pt.label }}</span>
              </div>
            }
          </div>
        </div>

        <!-- Status Distribution Donut Chart -->
        <div class="card donut-card">
          <div class="card-header">
            <h3>{{ 'dashboard.statusDistribution' | transloco }}</h3>
            <span class="total-chip">{{ bookings().length }} {{ 'dashboard.totalBookingsLabel' | transloco }}</span>
          </div>

          <div class="donut-layout">
            <div class="donut-svg-wrap">
              <svg viewBox="0 0 120 120" class="donut-svg">
                <circle cx="60" cy="60" r="46" fill="none" stroke="#EEF2F7" stroke-width="14"></circle>
                @for (seg of donutSegments(); track seg.key) {
                  <circle
                    cx="60"
                    cy="60"
                    r="46"
                    fill="none"
                    [attr.stroke]="seg.color"
                    stroke-width="14"
                    [attr.stroke-dasharray]="seg.dashArray"
                    [attr.stroke-dashoffset]="seg.dashOffset"
                    stroke-linecap="butt"
                    transform="rotate(-90 60 60)"
                  ></circle>
                }
              </svg>
              <div class="donut-center">
                <strong>{{ bookings().length }}</strong>
                <small>{{ 'bookingsPage.total' | transloco }}</small>
              </div>
            </div>

            <div class="donut-legend">
              @for (seg of donutSegments(); track seg.key) {
                <div class="legend-row">
                  <span class="legend-dot" [style.background]="seg.color"></span>
                  <span class="legend-name">{{ seg.labelKey | transloco }}</span>
                  <strong class="legend-val">{{ seg.count }} ({{ seg.pct }}%)</strong>
                </div>
              }
            </div>
          </div>
        </div>
      </div>

      <!-- Today's Schedule & Operational Grids -->
      <div class="content-grid" [class.hidden-during-load]="loading()">
        <!-- Today's Schedule (Chronological Timeline) -->
        <div class="card">
          <div class="card-header">
            <h3>{{ 'dashboard.todaysSchedule' | transloco }}</h3>
            <span class="gold-badge">{{ todaysSchedule().length }} {{ 'dashboard.today' | transloco }}</span>
          </div>

          @if (todaysSchedule().length === 0) {
            <div class="empty-schedule">
              <svg viewBox="0 0 24 24" width="32" height="32" fill="none" stroke="currentColor" stroke-width="1.5">
                <rect x="3" y="4" width="18" height="17" rx="2"/><path d="M8 2v4M16 2v4M3 10h18"/>
              </svg>
              <p>{{ 'dashboard.noRidesToday' | transloco }}</p>
            </div>
          } @else {
            <div class="schedule-timeline">
              @for (item of todaysSchedule(); track item.id) {
                <div class="schedule-row">
                  <div class="schedule-time">
                    <strong>{{ item.pickupTime || (item.pickupDateTime | date:'shortTime') }}</strong>
                  </div>
                  <div class="schedule-marker"></div>
                  <div class="schedule-info">
                    <div class="schedule-top">
                      <strong>{{ item.customerName }}</strong>
                      <span class="badge" [ngClass]="getStatusBadgeClass(item.statusName || item.status)">
                        {{ item.statusName || item.status }}
                      </span>
                    </div>
                    <small class="schedule-route">{{ item.pickupLocation }} → {{ item.dropoffLocation }}</small>
                    <small class="schedule-meta">{{ item.vehicleName || item.serviceName }}</small>
                  </div>
                </div>
              }
            </div>
          }
        </div>

        <!-- Fleet Overview List -->
        <div class="card">
          <div class="card-header">
            <h3>{{ 'dashboard.fleetOverview' | transloco }}</h3>
            <a [routerLink]="['/' + langService.currentLang() + '/vehicles']" class="card-link">{{ 'dashboard.manageFleet' | transloco }}</a>
          </div>
          <div class="fleet-list">
            @if (fleetOverview().length === 0) {
              <p style="margin: 0; color: #5C677D; font-size: 0.9rem; text-align: center; padding: 16px 0;">
                {{ 'vehiclesPage.noVehicles' | transloco }}
              </p>
            } @else {
              @for (v of fleetOverview(); track v.id) {
                <div class="fleet-item">
                  <div class="fleet-avatar">
                    <svg class="icon-outline icon-outline-lg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5">
                      <path d="M5 17h14M4 11l2.5-6h11L20 11M3 11h18v6H3z"/><circle cx="7" cy="17" r="2"/><circle cx="17" cy="17" r="2"/>
                    </svg>
                  </div>
                  <div class="fleet-details">
                    <strong>{{ v.name }}</strong>
                    <small>{{ v.make }} {{ v.model }} • {{ v.passengerCapacity }} {{ 'common.passengers' | transloco }}</small>
                  </div>
                  <span class="badge" [class.badge-success]="v.isActive" [class.badge-warning]="!v.isActive">
                    {{ (v.isActive ? 'common.available' : 'vehiclesPage.inactive') | transloco }}
                  </span>
                </div>
              }
            }
          </div>
        </div>
      </div>

      <!-- Recent Bookings Table -->
      <div class="card" [class.hidden-during-load]="loading()">
        <div class="card-header">
          <h3>{{ 'dashboard.recentBookings' | transloco }}</h3>
          <a [routerLink]="['/' + langService.currentLang() + '/bookings']" class="card-link">{{ 'common.all' | transloco }} →</a>
        </div>
        <div class="table-responsive">
          <table class="data-table mobile-cards-table">
            <thead>
              <tr>
                <th>{{ 'dashboard.bookingId' | transloco }}</th>
                <th>{{ 'dashboard.customer' | transloco }}</th>
                <th>{{ 'dashboard.vehicleType' | transloco }}</th>
                <th>{{ 'dashboard.dateTime' | transloco }}</th>
                <th>{{ 'dashboard.status' | transloco }}</th>
              </tr>
            </thead>
            <tbody>
              @if (recentBookings().length === 0) {
                <tr>
                  <td colspan="5" style="text-align: center; color: #5C677D; padding: 28px;">
                    {{ 'bookingsPage.noBookings' | transloco }}
                  </td>
                </tr>
              } @else {
                @for (b of recentBookings(); track b.id) {
                  <tr>
                    <td [attr.data-label]="'dashboard.bookingId' | transloco"><span class="ref-tag">{{ b.bookingReference }}</span></td>
                    <td [attr.data-label]="'dashboard.customer' | transloco"><strong>{{ b.customerName }}</strong></td>
                    <td [attr.data-label]="'dashboard.vehicleType' | transloco">{{ b.vehicleName || b.serviceName || 'Executive Chauffeur' }}</td>
                    <td [attr.data-label]="'dashboard.dateTime' | transloco">{{ b.pickupDate || (b.pickupDateTime | date:'shortDate') }} {{ b.pickupTime || '' }}</td>
                    <td [attr.data-label]="'dashboard.status' | transloco">
                      <span class="badge" [ngClass]="getStatusBadgeClass(b.statusName || b.status)">
                        {{ b.statusName || b.status }}
                      </span>
                    </td>
                  </tr>
                }
              }
            </tbody>
          </table>
        </div>
      </div>
    </div>
  `,
  styles: [`
    .page-container {
      display: flex;
      flex-direction: column;
      gap: 24px;
    }
    .hidden-during-load { display: none; }
    .page-header {
      display: flex;
      justify-content: space-between;
      align-items: center;
      flex-wrap: wrap;
      gap: 20px;
      padding: 26px 32px !important;
      background: #ffffff;
      border: 1px solid #E3E8F0;
      border-radius: 14px;
    }
    .page-title {
      font-family: var(--font-display, 'Marcellus', sans-serif);
      font-size: 1.75rem;
      font-weight: 700;
      color: #0A1633;
      margin: 0 0 6px;
      line-height: 1.25;
    }
    .page-subtitle { color: #5C677D; margin: 0; font-size: 0.95rem; }
    .btn {
      display: inline-flex;
      align-items: center;
      gap: 8px;
      padding: 10px 20px;
      border-radius: 10px;
      font-weight: 700;
      cursor: pointer;
      text-decoration: none;
      border: none;
      transition: all 0.2s ease;
    }
    .btn-primary {
      background: linear-gradient(135deg, #92701F, #735817);
      color: #ffffff;
      box-shadow: 0 4px 14px rgba(146, 112, 31, 0.25);
    }
    .btn-primary:hover { background: #735817; transform: translateY(-1px); }

    .stats-grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
      gap: 18px;
    }
    .stat-card {
      background: #ffffff;
      border: 1px solid #E3E8F0;
      border-radius: 14px;
      padding: 20px;
      display: flex;
      align-items: center;
      gap: 16px;
    }
    .stat-icon {
      width: 48px;
      height: 48px;
      border-radius: 12px;
      display: grid;
      place-items: center;
      flex-shrink: 0;
    }
    .stat-icon.navy { background: rgba(10, 22, 51, 0.08); color: #0A1633; }
    .stat-icon.crimson { background: rgba(146, 112, 31, 0.1); color: #92701F; }
    .stat-icon.gold { background: rgba(201, 165, 92, 0.16); color: #8A6920; }
    .stat-icon.warning { background: rgba(217, 119, 6, 0.12); color: #B45309; }

    .stat-info { display: flex; flex-direction: column; gap: 3px; min-width: 0; }
    .stat-label { font-size: 0.84rem; color: #5C677D; font-weight: 600; }
    .stat-value { font-size: 1.5rem; font-weight: 700; color: #0A1633; font-variant-numeric: tabular-nums; }
    .stat-trend { font-size: 0.76rem; color: #5C677D; font-weight: 600; display: inline-flex; gap: 4px; align-items: center; }
    .stat-trend.positive { color: #15803D; }
    .stat-trend.negative { color: #92701F; }

    /* Charts Row */
    .analytics-grid {
      display: grid;
      grid-template-columns: 1.5fr 1fr;
      gap: 20px;
    }
    @media (max-width: 1024px) {
      .analytics-grid { grid-template-columns: 1fr; }
    }

    .range-pills { display: inline-flex; gap: 6px; background: #F7F8FA; padding: 4px; border-radius: 10px; border: 1px solid #E3E8F0; }
    .range-pill {
      padding: 5px 12px;
      border-radius: 7px;
      border: none;
      background: transparent;
      color: #5C677D;
      font-size: 0.78rem;
      font-weight: 700;
      cursor: pointer;
    }
    .range-pill.active {
      background: #0A1633;
      color: #FFFFFF;
    }

    .bar-chart-wrap {
      display: flex;
      align-items: flex-end;
      gap: 10px;
      height: 190px;
      padding-top: 20px;
    }
    .bar-chart-wrap.dense { gap: 4px; }
    .bar-col {
      flex: 1;
      height: 100%;
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 6px;
      min-width: 0;
    }
    .bar-track {
      width: 100%;
      flex: 1;
      background: #F7F8FA;
      border-radius: 8px 8px 4px 4px;
      display: flex;
      align-items: flex-end;
      overflow: hidden;
    }
    .bar-fill {
      width: 100%;
      min-height: 4px;
      background: linear-gradient(180deg, #92701F 0%, #0A1633 100%);
      border-radius: 6px 6px 0 0;
      display: flex;
      justify-content: center;
      align-items: flex-start;
      transition: height 0.3s ease, filter 0.15s ease;
    }
    .bar-col:hover .bar-fill { filter: brightness(1.15); box-shadow: inset 0 2px 0 #C9A55C; }
    .bar-val { font-size: 0.68rem; color: #FFFFFF; font-weight: 700; margin-top: 4px; }
    .bar-lbl { font-size: 0.7rem; color: #5C677D; font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; max-width: 100%; }
    .bar-chart-wrap.dense .bar-lbl { font-size: 0.62rem; }

    /* Donut Chart */
    .total-chip {
      font-size: 0.78rem;
      font-weight: 700;
      padding: 4px 10px;
      border-radius: 999px;
      background: rgba(201, 165, 92, 0.16);
      color: #8A6920;
    }
    .donut-layout {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 20px;
      flex-wrap: wrap;
    }
    .donut-svg-wrap { position: relative; width: 150px; height: 150px; flex-shrink: 0; margin: 0 auto; }
    .donut-svg { width: 100%; height: 100%; }
    .donut-center {
      position: absolute;
      inset: 0;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      pointer-events: none;
    }
    .donut-center strong { font-size: 1.35rem; color: #0A1633; font-weight: 800; }
    .donut-center small { font-size: 0.7rem; color: #5C677D; font-weight: 600; }

    .donut-legend { flex: 1; min-width: 170px; display: flex; flex-direction: column; gap: 8px; }
    .legend-row { display: flex; align-items: center; gap: 8px; font-size: 0.82rem; }
    .legend-dot { width: 10px; height: 10px; border-radius: 50%; flex-shrink: 0; }
    .legend-name { flex: 1; color: #5C677D; font-weight: 600; }
    .legend-val { color: #0A1633; font-weight: 700; font-variant-numeric: tabular-nums; }

    /* Today's Schedule + Fleet */
    .content-grid {
      display: grid;
      grid-template-columns: 1.5fr 1fr;
      gap: 20px;
    }
    @media (max-width: 992px) {
      .content-grid { grid-template-columns: 1fr; }
    }
    .card {
      background: #ffffff;
      border: 1px solid #E3E8F0;
      border-radius: 14px;
      padding: 22px 24px;
    }
    .card-header {
      display: flex;
      justify-content: space-between;
      align-items: center;
      margin-bottom: 18px;
      gap: 10px;
    }
    .card-header h3 { margin: 0; font-size: 1.08rem; color: #0A1633; font-family: var(--font-display, 'Marcellus', sans-serif); }
    .card-link { color: #92701F; font-size: 0.85rem; font-weight: 700; text-decoration: none; }
    .card-link:hover { text-decoration: underline; }
    .gold-badge { padding: 4px 10px; border-radius: 999px; font-size: 0.74rem; }

    .schedule-timeline { display: flex; flex-direction: column; gap: 14px; }
    .schedule-row {
      display: flex;
      align-items: flex-start;
      gap: 12px;
      padding: 10px 12px;
      background: #F7F8FA;
      border: 1px solid #E3E8F0;
      border-radius: 10px;
    }
    .schedule-time { min-width: 66px; font-size: 0.85rem; color: #0A1633; font-weight: 700; padding-top: 2px; }
    .schedule-marker { width: 10px; height: 10px; border-radius: 50%; background: #C9A55C; margin-top: 6px; flex-shrink: 0; }
    .schedule-info { flex: 1; display: flex; flex-direction: column; gap: 3px; min-width: 0; }
    .schedule-top { display: flex; justify-content: space-between; align-items: center; gap: 8px; }
    .schedule-route { color: #0A1633; font-weight: 600; font-size: 0.82rem; }
    .schedule-meta { color: #5C677D; font-size: 0.76rem; }

    .empty-schedule {
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 8px;
      padding: 32px 16px;
      color: #5C677D;
      text-align: center;
    }
    .empty-schedule p { margin: 0; font-size: 0.88rem; }

    .table-responsive { overflow-x: auto; }
    .data-table { width: 100%; border-collapse: collapse; text-align: start; }
    .data-table th { padding: 12px; font-size: 0.78rem; color: #0A1633; border-bottom: 2px solid #E3E8F0; font-weight: 700; background: #F7F8FA; }
    .data-table td { padding: 12px; font-size: 0.88rem; color: #0A1633; border-bottom: 1px solid #F1F5F9; }
    .badge { padding: 4px 10px; border-radius: 999px; font-size: 0.74rem; font-weight: 700; display: inline-block; }

    .fleet-list { display: flex; flex-direction: column; gap: 14px; }
    .fleet-item { display: flex; align-items: center; justify-content: space-between; gap: 12px; padding-bottom: 12px; border-bottom: 1px solid #E3E8F0; }
    .fleet-item:last-child { border-bottom: none; padding-bottom: 0; }
    .fleet-avatar { width: 38px; height: 38px; border-radius: 10px; background: rgba(10, 22, 51, 0.06); color: #0A1633; display: grid; place-items: center; flex-shrink: 0; }
    .fleet-details { display: flex; flex-direction: column; flex: 1; min-width: 0; }
    .fleet-details strong { font-size: 0.9rem; color: #0A1633; }
    .fleet-details small { font-size: 0.75rem; color: #5C677D; }
  `]
})
export class DashboardComponent implements OnInit {
  readonly langService = inject(LanguageService);
  private readonly adminBookingsService = inject(AdminBookingsService);
  private readonly vehiclesService = inject(VehiclesService);
  private readonly publicService = inject(PublicService);
  private readonly platformId = inject(PLATFORM_ID);

  readonly bookings = signal<BookingRequestItem[]>([]);
  readonly vehicles = signal<Vehicle[]>([]);
  readonly services = signal<ServiceItem[]>([]);
  readonly reviews = signal<Review[]>([]);
  readonly loading = signal<boolean>(true);
  readonly chartRange = signal<7 | 30>(7);

  readonly activeBookingsCount = computed(() => {
    return this.bookings().filter(b => {
      const s = String(b.statusName || b.status || '').toLowerCase();
      return s === 'pending' || s === 'confirmed' || s === 'accepted' || s === 'inprogress' || s === '1' || s === '2' || s === '3';
    }).length;
  });

  readonly totalVehiclesCount = computed(() => this.vehicles().length);
  readonly activeVehiclesCount = computed(() => this.vehicles().filter(v => v.isActive).length);
  readonly availableServicesCount = computed(() => this.services().length);

  readonly averageRatingDisplay = computed(() => {
    const list = this.reviews();
    if (list.length === 0) return '—';
    const avg = list.reduce((sum, r) => sum + (Number(r.rating) || 0), 0) / list.length;
    return `${avg.toFixed(1)} / 5`;
  });

  // Week-over-week delta comparing last 7 days vs prior 7 days
  readonly weeklyDelta = computed(() => {
    const now = Date.now();
    const dayMs = 86400000;
    const sevenAgo = now - 7 * dayMs;
    const fourteenAgo = now - 14 * dayMs;

    let thisWeek = 0;
    let lastWeek = 0;
    for (const b of this.bookings()) {
      const rawDate = b.createdAt || b.pickupDateTime || b.pickupDate;
      if (!rawDate) continue;
      const t = new Date(rawDate).getTime();
      if (isNaN(t)) continue;
      if (t >= sevenAgo) thisWeek++;
      else if (t >= fourteenAgo && t < sevenAgo) lastWeek++;
    }
    return { thisWeek, lastWeek, diff: thisWeek - lastWeek };
  });

  // Daily Bar Chart for 7 or 30 days
  readonly chartBars = computed<ChartBarPoint[]>(() => {
    const days = this.chartRange();
    const list = this.bookings();
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const points: ChartBarPoint[] = [];
    let maxCount = 1;

    for (let i = days - 1; i >= 0; i--) {
      const d = new Date(today);
      d.setDate(today.getDate() - i);
      const iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      const count = list.filter(b => {
        const raw = (b.pickupDate || b.pickupDateTime || b.createdAt || '').slice(0, 10);
        return raw === iso;
      }).length;
      if (count > maxCount) maxCount = count;
      const lbl = days === 7 ? `${d.getDate()}/${d.getMonth() + 1}` : (i % 5 === 0 ? `${d.getDate()}/${d.getMonth() + 1}` : '');
      points.push({ label: lbl, count, heightPct: 0, dateStr: iso });
    }

    return points.map(p => ({
      ...p,
      heightPct: p.count === 0 ? 4 : Math.max(12, Math.round((p.count / maxCount) * 100))
    }));
  });

  // Donut Ring for Status Distribution
  readonly donutSegments = computed<DonutSegment[]>(() => {
    const list = this.bookings();
    const total = list.length;
    const circumference = 2 * Math.PI * 46; // ~289.03

    const groups = [
      { key: 'confirmed', labelKey: 'bookingsPage.confirmed', color: '#15803D', match: (s: string) => s === 'confirmed' || s === 'accepted' || s === '2' },
      { key: 'pending', labelKey: 'bookingsPage.pending', color: '#D97706', match: (s: string) => s === 'pending' || s === '1' },
      { key: 'inProgress', labelKey: 'common.inProgress', color: '#1B4F9C', match: (s: string) => s === 'inprogress' || s === '3' },
      { key: 'completed', labelKey: 'bookingsPage.completed', color: '#0A1633', match: (s: string) => s === 'completed' || s === '4' },
      { key: 'cancelled', labelKey: 'bookingsPage.cancelled', color: '#92701F', match: (s: string) => s === 'cancelled' || s === 'rejected' || s === '5' || s === '6' }
    ];

    let offset = 0;
    return groups.map(g => {
      const count = list.filter(b => g.match(String(b.statusName || b.status || '').toLowerCase())).length;
      const fraction = total > 0 ? count / total : 0;
      const segLen = fraction * circumference;
      const seg: DonutSegment = {
        key: g.key,
        labelKey: g.labelKey,
        count,
        pct: total > 0 ? Math.round(fraction * 100) : 0,
        color: g.color,
        dashArray: `${segLen} ${circumference - segLen}`,
        dashOffset: -offset
      };
      offset += segLen;
      return seg;
    });
  });

  // Today's Schedule sorted chronologically
  readonly todaysSchedule = computed(() => {
    const today = new Date();
    const isoToday = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
    return this.bookings()
      .filter(b => {
        const dt = (b.pickupDateTime || b.pickupDate || '').slice(0, 10);
        return dt === isoToday;
      })
      .sort((a, b) => new Date(a.pickupDateTime || a.pickupDate || 0).getTime() - new Date(b.pickupDateTime || b.pickupDate || 0).getTime());
  });

  readonly recentBookings = computed(() => this.bookings().slice(0, 5));
  readonly fleetOverview = computed(() => this.vehicles().slice(0, 4));

  ngOnInit(): void {
    if (!isPlatformBrowser(this.platformId)) {
      this.loading.set(false);
      return;
    }

    let pending = 4;
    const finishOne = () => {
      pending--;
      if (pending <= 0) this.loading.set(false);
    };

    this.adminBookingsService.getAllBookings().subscribe({
      next: (res) => { this.bookings.set(res.data || []); finishOne(); },
      error: () => finishOne()
    });

    this.vehiclesService.getAllFleetVehicles(false).subscribe({
      next: (res) => { this.vehicles.set(res.data || []); finishOne(); },
      error: () => {
        this.publicService.getVehicles().subscribe({
          next: (res) => { this.vehicles.set(res || []); finishOne(); },
          error: () => finishOne()
        });
      }
    });

    this.publicService.getServices().subscribe({
      next: (res) => { this.services.set(res || []); finishOne(); },
      error: () => finishOne()
    });

    this.publicService.getReviews().subscribe({
      next: (res) => { this.reviews.set(res || []); finishOne(); },
      error: () => finishOne()
    });
  }

  getStatusBadgeClass(status: string | number | undefined): string {
    const s = String(status || '').toLowerCase();
    if (s === 'confirmed' || s === 'accepted' || s === '2') return 'badge-success';
    if (s === 'pending' || s === '1') return 'badge-warning';
    if (s === 'completed' || s === '4') return 'status-completed';
    if (s === 'cancelled' || s === 'rejected' || s === '5' || s === '6') return 'badge-danger';
    return 'badge-info';
  }
}

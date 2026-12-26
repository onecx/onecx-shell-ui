import { inject, Injectable } from '@angular/core'
import { PermissionsRpcTopic } from '@onecx/integration-interface'
import { catchError, filter, map, mergeMap, Observable, of, retry } from 'rxjs'
import { PermissionBffService } from 'src/app/shared/generated'
import { PermissionsCacheService } from './permissions-cache.service'

@Injectable({ providedIn: 'root' })
export class PermissionProxyService {
  private readonly permissionsTopic$ = new PermissionsRpcTopic()

  private readonly permissionsService: PermissionBffService = inject(PermissionBffService)
  private readonly permissionsCacheService: PermissionsCacheService = inject(PermissionsCacheService)

  init(): void {
    this.permissionsTopic$
      .pipe(
        filter((message) => message.permissions === undefined),
        mergeMap((message) =>
          this.permissionsCacheService
            .getPermissions(message.appId, message.productName, (appId, productName) =>
              this.loadPermissions(appId, productName)
            )
            .pipe(map((permissions) => ({ message, permissions })))
        )
      )
      .subscribe(({ message, permissions }) => {
        const answer = {
          appId: message.appId,
          productName: message.productName,
          permissions: permissions
        }
        this.permissionsTopic$.publish(answer)
      })
  }

  private loadPermissions(appId: string, productName: string): Observable<string[]> {
    return this.permissionsService.getPermissions({ appId, productName }).pipe(
      retry({ delay: 500, count: 3 }),
      catchError(() => {
        console.error('Unable to load permissions for ', appId, productName)
        return of({ permissions: [] })
      }),
      map(({ permissions }) => permissions)
    )
  }
}

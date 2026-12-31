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
            .pipe(
              // Behind the cache, so that a failure is not cached and the next request asks again
              catchError(() => this.withoutPermissions(message.appId, message.productName)),
              map((permissions) => ({ message, permissions }))
            )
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
      map(({ permissions }) => permissions)
    )
  }

  private withoutPermissions(appId: string, productName: string): Observable<string[]> {
    console.error('Unable to load permissions for ', appId, productName)
    return of([])
  }
}

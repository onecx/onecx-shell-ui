import { NgModule } from '@angular/core'
import { RouterModule, Routes } from '@angular/router'
import { TranslateModule } from '@ngx-translate/core'

import { AboutComponent } from './components/about.component'

const routes: Routes = [
  {
    path: '',
    component: AboutComponent,
    title: 'PAGE_TITLES.ABOUT'
  }
]

@NgModule({
  imports: [AboutComponent, RouterModule.forChild(routes), TranslateModule]
})
export class AboutModule {}

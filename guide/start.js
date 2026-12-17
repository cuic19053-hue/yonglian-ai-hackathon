'use strict'
const key = new URLSearchParams(location.search).get('project')
const project = globalThis.ylProjects.find(p=>p.key===key && p.launch)
const nameEl = document.querySelector('#name')
if(project){
  const {launch, title, demo} = project
  document.title = title+' · 启动说明'
  nameEl.textContent = title
  document.querySelector('#requirements').textContent = '需要 '+launch.requires+'。依次运行以下命令。'
  document.querySelector('#commands').textContent = 'cd '+[key,launch.cwd].filter(Boolean).join('/')+'\n'+launch.command
  document.querySelector('#visit').href = launch.url
  document.querySelector('#address').textContent = launch.url
  document.querySelector('#demo').textContent = demo
  document.querySelector('.launch').hidden = false
}else{
  nameEl.textContent = '请从演示目录选择项目'
}

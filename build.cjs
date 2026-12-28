const fs=require('node:fs'), esbuild=require('esbuild');
const read=file=>fs.readFileSync(file,'utf8');
async function build(){
 fs.mkdirSync('dist',{recursive:true});
 const auth=await esbuild.build({stdin:{contents:"export {createClient} from '@supabase/supabase-js'",resolveDir:process.cwd()},platform:'browser',target:'es2020',bundle:true,minify:true,write:false,format:'iife',globalName:'CarAuth'});
 const styles=await require('postcss')([require('tailwindcss')({
  content:['./index.html','./src/*.js'],theme:{extend:{fontFamily:{sans:['system-ui','-apple-system','sans-serif']}}},
  safelist:['bg-rose-500','bg-amber-500','bg-emerald-500']
 })]).process('@tailwind base;@tailwind components;@tailwind utilities;',{from:undefined});
 const css=esbuild.transformSync(styles.css,{loader:'css',minify:true}).code;
 const page=read('index.html').replace('<link rel="stylesheet" href="/app.css">',()=>'<style>'+css+'</style>')
  .replace(/<script src="\/([^"]+)"><\/script>/g,(_,file)=>'<script>\n'+(file==='auth.js'?auth.outputFiles[0].text:read(file)).replace(/<\/script/gi,'<\\/script')+'\n</script>');
 if(!page.includes('function beginExtras()')||!css.includes('.grid-cols-6')||!page.includes('CarAuth'))throw Error('Incomplete shell');
 fs.writeFileSync('dist/index.html',page);
 fs.copyFileSync('manifest.json','dist/manifest.json');
 const version=require('node:crypto').createHash('sha256').update(page).digest('hex').slice(0,16);
 fs.writeFileSync('dist/sw.js',read('sw.js').replace('BUILD_ID',version));
}
build().catch(e=>{console.error(e);process.exit(1)});
